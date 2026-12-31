import "../../src/test-bootstrap";
import { it } from "vitest";
import { Attacker } from "../../src/mud/lib/spike/Attacker";
it("fails inside mud code, so its trace can be read", () => { Attacker.attempts().construct!(); });
