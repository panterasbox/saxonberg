import "../../src/test-bootstrap";
import { it, expect } from "vitest";
import { StuffApi } from "../../src/mud/api/stuff";
it("loads", () => { expect(typeof StuffApi.clone).toBe("function"); });
