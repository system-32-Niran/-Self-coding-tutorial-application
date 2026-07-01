export function guideOutputShape() {
  return {
    goal: "string",
    detectedStack: ["string"],
    items: [
      {
        id: "string",
        title: "string",
        summary: "string",
        kind: "file|feature|concept|step",
        suggestedFile: "optional string",
        order: "number"
      }
    ],
    suggestedSkills: ["SkillCardInput[]"]
  };
}

export function detailOutputShape() {
  return {
    detail: {
      itemId: "string",
      purpose: "string",
      howToUse: "string",
      techniques: ["string"],
      caution: ["string"],
      commentSkeleton: ["string"],
      tinyExample: "string",
      practiceTasks: ["string"]
    },
    suggestedSkills: ["SkillCardInput[]"]
  };
}

export function reviewOutputShape() {
  return {
    warnings: [
      {
        severity: "info|warning|danger",
        title: "string",
        message: "string",
        line: "optional number",
        suggestion: "string"
      }
    ],
    nextSteps: ["string"],
    suggestedSkills: ["SkillCardInput[]"]
  };
}
