/* Recorded replies of the People Data Labs connector: the vendor's refusals, written by hand in its reply shape
   ({ status, error: { type, message } }). Invented data: no reply here was recorded from a live call. */

/** @type {{ [status: number]: { status: number, error: { type: string, message: string } } }} */
export const REFUSALS = {
  400: { status: 400, error: { type: "invalid_request_error", message: "the query could not be read" } },
  401: { status: 401, error: { type: "authentication_error", message: "the API key is not valid" } },
  402: { status: 402, error: { type: "payment_required", message: "the account has reached its maximum of credits" } },
  403: { status: 403, error: { type: "forbidden", message: "the key may not use this address" } },
  404: { status: 404, error: { type: "not_found", message: "no records were found matching the search" } },
  429: { status: 429, error: { type: "rate_limit_error", message: "too many requests: wait before the next one" } },
  500: { status: 500, error: { type: "internal_error", message: "an error on the service's side" } },
  503: { status: 503, error: { type: "service_unavailable", message: "the service is not available now" } }
};
