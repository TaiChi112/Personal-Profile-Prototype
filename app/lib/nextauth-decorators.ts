interface MockAuthSession {
  user: {
    id: string;
    name: string;
    email: string;
  };
  expires: string;
}

export function withAuth<TArgs extends unknown[], TResult>(
  handler: (...args: [...TArgs, MockAuthSession]) => TResult | Promise<TResult>,
) {
  return async (...args: TArgs) => {
    const session: MockAuthSession = {
      user: {
        id: "mock-user-id",
        name: "Mock User",
        email: "mock@example.com",
      },
      expires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };

    return handler(...args, session);
  };
}
