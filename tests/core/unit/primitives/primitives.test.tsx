import { describe, expect, it, mock } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { MicroAppShell } from "@/app/components/layout/MicroAppShell";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  DialogModal,
  EmptyState,
  Input,
  Select,
  StatCard,
  Tabs,
  Textarea,
} from "@/app/components/primitives";

describe("Stock UI Primitives", () => {
  it("renders Button variants, disabled state, and card layout", () => {
    const onClick = mock();
    render(
      <div>
        <Button variant="primary" onClick={onClick}>
          Save Changes
        </Button>
        <Button variant="danger" disabled>
          Delete Locked
        </Button>
        <Button layout="card" variant="subtle" data-testid="card-action-btn">
          <span>Tile Title</span>
        </Button>
      </div>,
    );

    const primary = screen.getByRole("button", { name: "Save Changes" });
    fireEvent.click(primary);
    expect(onClick).toHaveBeenCalledTimes(1);

    const disabledBtn = screen.getByRole("button", { name: "Delete Locked" });
    expect((disabledBtn as HTMLButtonElement).disabled).toBe(true);

    const cardBtn = screen.getByTestId("card-action-btn");
    expect(cardBtn.className).toContain("flex-col");
    expect(cardBtn.className).not.toContain("inline-flex");
  });

  it("renders Card tones, Badge variants, and AlertBanner semantics", () => {
    render(
      <div>
        <Card tone="panel" data-testid="panel-card">
          Panel Body
        </Card>
        <Badge variant="success" data-testid="status-badge">
          HEALTHY
        </Badge>
        <AlertBanner tone="warning">Quota near limit</AlertBanner>
      </div>,
    );

    expect(screen.getByTestId("panel-card").className).toContain("bg-white");
    expect(screen.getByTestId("status-badge").textContent).toBe("HEALTHY");
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Quota near limit");
  });

  it("renders accessible Tabs and switches active tab on click", () => {
    const onChange = mock();
    render(
      <Tabs
        ariaLabel="Inspector Tabs"
        value="overview"
        onChange={onChange}
        options={[
          { id: "overview", label: "Overview", testId: "tab-overview" },
          { id: "audit", label: "Audit", testId: "tab-audit" },
        ]}
      />,
    );

    const overview = screen.getByTestId("tab-overview");
    const audit = screen.getByTestId("tab-audit");
    expect(overview.getAttribute("aria-selected")).toBe("true");
    expect(audit.getAttribute("aria-selected")).toBe("false");

    fireEvent.click(audit);
    expect(onChange).toHaveBeenCalledWith("audit");
  });

  it("renders DialogModal when open and closes on Escape or close button", () => {
    const onClose = mock();
    const { rerender } = render(
      <DialogModal
        open={false}
        onClose={onClose}
        titleId="modal-title"
        title="Hidden Modal"
      >
        <p>Secret Content</p>
      </DialogModal>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(
      <DialogModal
        open={true}
        onClose={onClose}
        titleId="modal-title"
        title="Export Bundle"
        closeTestId="close-modal-btn"
      >
        <p>Ready for download</p>
      </DialogModal>,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-labelledby")).toBe("modal-title");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("close-modal-btn"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("wires Input, Select, and Textarea labels, hints, and error state", () => {
    render(
      <form>
        <Input
          id="project-name"
          label="Project Title"
          hint="Short identifier"
          defaultValue="StateFlow"
        />
        <Input
          id="budget-limit"
          label="Budget Limit"
          error="Must be positive"
          defaultValue="-5"
        />
        <Select
          id="mode-select"
          label="Execution Mode"
          defaultValue="LOCAL_ONLY"
          options={[
            { value: "AUTO", label: "AUTO" },
            { value: "LOCAL_ONLY", label: "LOCAL_ONLY" },
          ]}
        />
        <Textarea
          id="notes-field"
          label="Review Notes"
          hint="Optional summary"
          defaultValue="All good"
        />
      </form>,
    );

    const projectInput = screen.getByLabelText("Project Title");
    expect(projectInput.getAttribute("aria-describedby")).toBe(
      "project-name-hint",
    );
    expect(projectInput.getAttribute("aria-invalid")).toBeNull();

    const errorInput = screen.getByLabelText("Budget Limit");
    expect(errorInput.getAttribute("aria-invalid")).toBe("true");
    expect(errorInput.getAttribute("aria-describedby")).toBe(
      "budget-limit-error",
    );
    expect(screen.getByText("Must be positive").getAttribute("role")).toBe(
      "alert",
    );

    const modeSelect = screen.getByLabelText(
      "Execution Mode",
    ) as HTMLSelectElement;
    expect(modeSelect.value).toBe("LOCAL_ONLY");

    const notes = screen.getByLabelText("Review Notes") as HTMLTextAreaElement;
    expect(notes.value).toBe("All good");
  });

  it("renders StatCard and EmptyState", () => {
    render(
      <div>
        <StatCard
          label="Active Guards"
          value="42"
          subtitle="All passing"
          testId="stat-guards"
          valueTestId="stat-guards-val"
        />
        <EmptyState
          title="No audit events"
          description="Run a simulation to collect telemetry."
          action={<Button size="xs">Reset Filter</Button>}
        />
      </div>,
    );

    expect(screen.getByTestId("stat-guards-val").textContent).toBe("42");
    expect(screen.getByText("All passing")).toBeTruthy();
    expect(screen.getByText("No audit events")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reset Filter" })).toBeTruthy();
  });

  it("applies .dark subtree scoping only when MicroAppShell theme is dark", () => {
    const { container, rerender } = render(
      <MicroAppShell title="Adaptive Tool" theme="adaptive">
        <div>Body</div>
      </MicroAppShell>,
    );
    expect(container.firstElementChild?.className).not.toContain(
      "dark min-h-screen",
    );

    rerender(
      <MicroAppShell
        title="Dark Workbench"
        theme="dark"
        statusLabel="IDLE"
        statusTestId="shell-status"
      >
        <div>Body</div>
      </MicroAppShell>,
    );
    expect(container.firstElementChild?.className).toContain(
      "dark min-h-screen",
    );
    expect(screen.getByTestId("shell-status").textContent).toBe("IDLE");
    expect(
      screen.getByRole("heading", { name: "Dark Workbench" }),
    ).toBeTruthy();
  });
});
