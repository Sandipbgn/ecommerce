export interface HttpErrorDetail {
  path: string;
  message: string;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: HttpErrorDetail[],
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
