import test from "node:test";
import assert from "node:assert/strict";
import { analyzeLocally } from "../localAnalyzer.js";

test("warns when Java constructor incorrectly uses void", () => {
  const result = analyzeLocally({
    relativePath: "Student.java",
    code: "public class Student {\n  public void Student() {}\n}"
  });

  assert.equal(result.warnings.some((warning) => warning.title.includes("Constructor")), true);
});

test("suggests OOP skills for Java files", () => {
  const result = analyzeLocally({
    relativePath: "Student.java",
    code: "public class Student {}"
  });

  assert.equal(result.suggestedSkills.some((skill) => skill.name === "Constructor"), true);
  assert.equal(result.suggestedSkills.some((skill) => skill.name === "Getter và Setter"), true);
});
