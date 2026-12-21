import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const TARGET_DIRS = ["content", "app", "components", "lib", "messages"];
const IGNORED_DIRS = new Set(["node_modules", ".next", ".git"]);
const TEXT_EXT_RE = /\.(md|mdx|ts|tsx|js|jsx|mjs|cjs|json|css)$/i;
const EMOJI_RE = /\p{Extended_Pictographic}/u;

function collectViolations(rootDir: string): string[] {
	const violations: string[] = [];

	const walk = (dir: string) => {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			if (IGNORED_DIRS.has(entry.name)) continue;
			const fullPath = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				walk(fullPath);
				continue;
			}
			if (!TEXT_EXT_RE.test(entry.name)) continue;
			const content = fs.readFileSync(fullPath, "utf8");
			if (!EMOJI_RE.test(content)) continue;

			const lines = content.split("\n");
			lines.forEach((line, idx) => {
				if (EMOJI_RE.test(line)) {
					const rel = path.relative(rootDir, fullPath);
					violations.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 100)}`);
				}
			});
		}
	};

	for (const relDir of TARGET_DIRS) {
		const absDir = path.join(rootDir, relDir);
		if (fs.existsSync(absDir)) {
			walk(absDir);
		}
	}

	return violations;
}

describe("zero-emoji guard", () => {
	it("contains no Unicode pictographic emojis in content, app, components, lib, or messages", () => {
		const rootDir = path.resolve(import.meta.dir, "../..");
		const violations = collectViolations(rootDir);
		expect(violations).toEqual([]);
	});
});
