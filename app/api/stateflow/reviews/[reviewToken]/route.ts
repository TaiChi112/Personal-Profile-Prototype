import {
  AddReviewCommentSchema,
  ReviewTokenActionSchema,
  buildStateFlowProblem,
  buildStateFlowResponseHeaders,
} from "@/app/lib/stateflow/contracts";
import { dispatchWorkspaceWebhookEvent } from "@/app/lib/stateflow/outboundWebhooks";
import {
  ReviewConflictError,
  ReviewInvalidPinError,
  getStateFlowReviewRepository,
} from "@/app/lib/stateflow/reviewRepository";
import {
  handleStrictDbProblem,
  runWithStrictDbGuard,
} from "@/app/lib/stateflow/sessionAuth";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ reviewToken: string }>;
}

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { reviewToken } = await context.params;
  const url = new URL(request.url);
  const pin =
    request.headers.get("x-stateflow-review-pin") ??
    url.searchParams.get("pin") ??
    undefined;

  const repo = getStateFlowReviewRepository();
  return runWithStrictDbGuard(
    `/api/stateflow/reviews/${reviewToken}`,
    async () => {
      const pkg = await repo.getByToken(reviewToken, pin);

      if (!pkg) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/review-not-found",
          title: "Review Package Not Found",
          status: 404,
          detail: `Review package with token '${reviewToken}' was not found.`,
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }

      const headers = buildStateFlowResponseHeaders(repo.getStorageMode());

      if (pkg.requiresPin) {
        const isUnlocked = Boolean(
          pin && (await repo.verifyPin(reviewToken, pin)),
        );
        if (!isUnlocked) {
          return Response.json(
            {
              ok: true,
              requiresPin: true,
              package: {
                reviewToken: pkg.reviewToken,
                workflowId: pkg.workflowId,
                presetId: pkg.presetId,
                status: pkg.status,
                requiresPin: true,
                hasPin: true,
                createdAt: pkg.createdAt,
                updatedAt: pkg.updatedAt,
              },
            },
            {
              status: 200,
              headers,
            },
          );
        }
      }

      if (pkg.decision && "pin" in (pkg.decision as Record<string, unknown>)) {
        delete (pkg.decision as Record<string, unknown>).pin;
      }

      return Response.json(
        {
          ok: true,
          package: pkg,
        },
        {
          status: 200,
          headers,
        },
      );
    },
  );
}

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { reviewToken } = await context.params;

  let bodyText = "";
  try {
    bodyText = await request.text();
  } catch {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-json",
      title: "Malformed JSON Payload",
      status: 400,
      detail: "Unable to read request payload.",
      instance: `/api/stateflow/reviews/${reviewToken}`,
    });
  }

  let json: unknown;
  try {
    json = JSON.parse(bodyText);
  } catch {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-json",
      title: "Malformed JSON Payload",
      status: 400,
      detail: "Request body is not valid JSON.",
      instance: `/api/stateflow/reviews/${reviewToken}`,
    });
  }

  const raw =
    json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  let action = raw.action;
  if (!action) {
    if ("decision" in raw && "signerName" in raw) {
      action = "SUBMIT_DECISION";
    } else if ("authorName" in raw && "message" in raw) {
      action = "ADD_COMMENT";
    } else if ("pin" in raw && Object.keys(raw).length === 1) {
      action = "VERIFY_PIN";
    }
  }

  const normalized = { ...raw, action };
  const parsed = ReviewTokenActionSchema.safeParse(normalized);

  if (!parsed.success) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-review-payload",
      title: "Invalid Review Action Payload",
      status: 400,
      detail: "The provided action payload failed schema validation.",
      instance: `/api/stateflow/reviews/${reviewToken}`,
      issues: parsed.error.issues,
    });
  }

  const repo = getStateFlowReviewRepository();
  const existing = await repo.getByToken(reviewToken);
  if (!existing) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/review-not-found",
      title: "Review Package Not Found",
      status: 404,
      detail: `Review package with token '${reviewToken}' was not found.`,
      instance: `/api/stateflow/reviews/${reviewToken}`,
    });
  }

  const headers = buildStateFlowResponseHeaders(repo.getStorageMode());

  if (parsed.data.action === "VERIFY_PIN") {
    const isValid = await repo.verifyPin(reviewToken, parsed.data.pin);
    if (isValid) {
      return Response.json(
        {
          ok: true,
          valid: true,
        },
        {
          status: 200,
          headers,
        },
      );
    }
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-pin",
      title: "Invalid Review PIN Passcode",
      status: 401,
      detail: "The provided PIN passcode is incorrect.",
      instance: `/api/stateflow/reviews/${reviewToken}`,
    });
  }

  if (parsed.data.action === "ADD_COMMENT") {
    const pinCandidate =
      parsed.data.pin ??
      request.headers.get("x-stateflow-review-pin") ??
      undefined;

    if (existing.requiresPin) {
      if (!pinCandidate) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/pin-required",
          title: "Review Package Protected by PIN",
          status: 403,
          detail:
            "This review package requires a valid PIN passcode to add comments.",
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }
      const isPinValid = await repo.verifyPin(reviewToken, pinCandidate);
      if (!isPinValid) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/invalid-pin",
          title: "Invalid Review PIN Passcode",
          status: 401,
          detail: "The provided PIN passcode is incorrect.",
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }
    }

    try {
      const comment = await repo.addComment(
        reviewToken,
        parsed.data,
        pinCandidate,
      );
      return Response.json(
        {
          ok: true,
          comment,
        },
        {
          status: 201,
          headers,
        },
      );
    } catch (error) {
      const strictProblem = handleStrictDbProblem(
        error,
        `/api/stateflow/reviews/${reviewToken}`,
      );
      if (strictProblem) return strictProblem;
      if (error instanceof ReviewInvalidPinError) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/invalid-pin",
          title: "Invalid Review PIN Passcode",
          status: 401,
          detail: error.message,
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }
      const message =
        error instanceof Error ? error.message : "Internal server error";
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/internal-error",
        title: "Internal Server Error",
        status: 500,
        detail: message,
        instance: `/api/stateflow/reviews/${reviewToken}`,
      });
    }
  }

  if (parsed.data.action === "SUBMIT_DECISION") {
    const pinCandidate =
      parsed.data.pin ??
      request.headers.get("x-stateflow-review-pin") ??
      undefined;

    if (existing.requiresPin) {
      if (!pinCandidate) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/pin-required",
          title: "Review Package Protected by PIN",
          status: 403,
          detail:
            "This review package requires a valid PIN passcode to submit a decision.",
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }
      const isPinValid = await repo.verifyPin(reviewToken, pinCandidate);
      if (!isPinValid) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/invalid-pin",
          title: "Invalid Review PIN Passcode",
          status: 401,
          detail: "The provided PIN passcode is incorrect.",
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }
    }

    if (existing.status === "APPROVED" || existing.status === "REJECTED") {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/review-finalized-conflict",
        title: "Review Already Finalized",
        status: 409,
        detail: `Review package '${reviewToken}' has already been finalized as '${existing.status}' and is immutable.`,
        instance: `/api/stateflow/reviews/${reviewToken}`,
      });
    }

    try {
      const updatedPackage = await repo.submitDecision(reviewToken, {
        ...parsed.data,
        pin: pinCandidate,
      });
      if (
        updatedPackage.decision &&
        "pin" in (updatedPackage.decision as Record<string, unknown>)
      ) {
        delete (updatedPackage.decision as Record<string, unknown>).pin;
      }
      await dispatchWorkspaceWebhookEvent({
        workspaceId: updatedPackage.workspaceId,
        eventType: "review.decided",
        data: {
          reviewToken,
          workflowId: updatedPackage.workflowId,
          changeOrderId: updatedPackage.changeOrder.id,
          changeOrderNumber: updatedPackage.changeOrder.changeOrderNumber,
          decision: parsed.data.decision,
          signerName: parsed.data.signerName,
          status: updatedPackage.status,
        },
      });
      return Response.json(
        {
          ok: true,
          package: updatedPackage,
        },
        {
          status: 200,
          headers,
        },
      );
    } catch (error) {
      const strictProblem = handleStrictDbProblem(
        error,
        `/api/stateflow/reviews/${reviewToken}`,
      );
      if (strictProblem) return strictProblem;
      if (error instanceof ReviewConflictError) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/review-finalized-conflict",
          title: "Review Already Finalized",
          status: 409,
          detail: error.message,
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }
      if (error instanceof ReviewInvalidPinError) {
        return buildStateFlowProblem({
          type: "https://stateflow.local/errors/invalid-pin",
          title: "Invalid Review PIN Passcode",
          status: 401,
          detail: error.message,
          instance: `/api/stateflow/reviews/${reviewToken}`,
        });
      }
      const message =
        error instanceof Error ? error.message : "Internal server error";
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/internal-error",
        title: "Internal Server Error",
        status: 500,
        detail: message,
        instance: `/api/stateflow/reviews/${reviewToken}`,
      });
    }
  }

  return buildStateFlowProblem({
    type: "https://stateflow.local/errors/invalid-action",
    title: "Invalid Action",
    status: 400,
    detail: "Unsupported review action.",
    instance: `/api/stateflow/reviews/${reviewToken}`,
  });
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { reviewToken } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-json",
      title: "Malformed JSON Payload",
      status: 400,
      detail: "Request body is not valid JSON.",
      instance: `/api/stateflow/reviews/${reviewToken}`,
    });
  }

  const parsed = AddReviewCommentSchema.safeParse(json);
  if (!parsed.success) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/invalid-review-payload",
      title: "Invalid Review Comment Payload",
      status: 400,
      detail: "The provided comment payload failed schema validation.",
      instance: `/api/stateflow/reviews/${reviewToken}`,
      issues: parsed.error.issues,
    });
  }

  const repo = getStateFlowReviewRepository();
  const existing = await repo.getByToken(reviewToken);
  if (!existing) {
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/review-not-found",
      title: "Review Package Not Found",
      status: 404,
      detail: `Review package with token '${reviewToken}' was not found.`,
      instance: `/api/stateflow/reviews/${reviewToken}`,
    });
  }

  const pinCandidate =
    parsed.data.pin ??
    request.headers.get("x-stateflow-review-pin") ??
    undefined;

  if (existing.requiresPin) {
    if (!pinCandidate) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/pin-required",
        title: "Review Package Protected by PIN",
        status: 403,
        detail:
          "This review package requires a valid PIN passcode to add comments.",
        instance: `/api/stateflow/reviews/${reviewToken}`,
      });
    }
    const isPinValid = await repo.verifyPin(reviewToken, pinCandidate);
    if (!isPinValid) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-pin",
        title: "Invalid Review PIN Passcode",
        status: 401,
        detail: "The provided PIN passcode is incorrect.",
        instance: `/api/stateflow/reviews/${reviewToken}`,
      });
    }
  }

  try {
    const comment = await repo.addComment(
      reviewToken,
      parsed.data,
      pinCandidate,
    );
    const headers = buildStateFlowResponseHeaders(repo.getStorageMode());
    return Response.json(
      {
        ok: true,
        comment,
      },
      {
        status: 201,
        headers,
      },
    );
  } catch (error) {
    const strictProblem = handleStrictDbProblem(
      error,
      `/api/stateflow/reviews/${reviewToken}`,
    );
    if (strictProblem) return strictProblem;
    if (error instanceof ReviewInvalidPinError) {
      return buildStateFlowProblem({
        type: "https://stateflow.local/errors/invalid-pin",
        title: "Invalid Review PIN Passcode",
        status: 401,
        detail: error.message,
        instance: `/api/stateflow/reviews/${reviewToken}`,
      });
    }
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return buildStateFlowProblem({
      type: "https://stateflow.local/errors/internal-error",
      title: "Internal Server Error",
      status: 500,
      detail: message,
      instance: `/api/stateflow/reviews/${reviewToken}`,
    });
  }
}
