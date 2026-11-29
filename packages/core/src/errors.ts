export class FloorBusyError extends Error {
  constructor(holder: string, requester: string) {
    super(`floor is held by ${holder}; ${requester} cannot take it`);
    this.name = "FloorBusyError";
  }
}

export class NotUsersTurnError extends Error {
  constructor(status: string) {
    super(`it is not the user's turn (session status: ${status})`);
    this.name = "NotUsersTurnError";
  }
}
