/** Thrown by the models when a request cannot go ahead. The API sends `status` and `message` to the client. */
export default class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
