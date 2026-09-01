import util from "node:util";

const legacyUtil = util as unknown as Record<string, unknown>;

if (typeof legacyUtil.isNullOrUndefined !== "function") {
  legacyUtil.isNullOrUndefined = (value: unknown) =>
    value === null || value === undefined;
}

if (typeof legacyUtil.isNull !== "function") {
  legacyUtil.isNull = (value: unknown) => value === null;
}
