import { ErrorCode } from '@openfeature/web-sdk';

/** The server's error codes that OpenFeature also defines. */
const KnownCodes: ReadonlyMap<string, ErrorCode> = new Map([
  [ErrorCode.PARSE_ERROR, ErrorCode.PARSE_ERROR],
  [ErrorCode.FLAG_NOT_FOUND, ErrorCode.FLAG_NOT_FOUND],
  [ErrorCode.GENERAL, ErrorCode.GENERAL],
]);

/** Maps an error code sent by the server to OpenFeature's; anything unknown is GENERAL. */
export function serverErrorCode(code: string | undefined): ErrorCode {
  return (code === undefined ? undefined : KnownCodes.get(code)) ?? ErrorCode.GENERAL;
}
