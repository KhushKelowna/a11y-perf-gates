/** Serves the fixture site for the action's own test. npm run fixture -- <port> [case id] */
import { z } from "zod";
import { CASES } from "../src/selftest/cases.ts";
import { serveFixture } from "../src/selftest/server.ts";

const [port, id] = process.argv.slice(2);
const change = CASES.find((c) => c.id === id);
if (id !== undefined && !change) throw new Error(`no case "${id}"`);
const { url } = await serveFixture(change, z.coerce.number().int().positive().parse(port));
console.log(url);
