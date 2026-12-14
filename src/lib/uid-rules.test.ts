
import { extractUid as ex2 } from "./uid-rules";
import { test as t2, expect as e2 } from "vitest";
t2("copy icon glued after UID is trimmed", () => { e2(ex2("UID:2359121639C")).toBe("2359121639"); });
