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
      mode: "detail|more|answer",
      depth: "number",
      purpose: "string",
      howToUse: "string",
      techniques: ["string"],
      caution: ["string"],
      commentSkeleton: ["string"],
      tinyExample: "string",
      practiceTasks: ["string"],
      deeperHints: ["string"],
      completeCode: "optional string; only when mode is answer; complete runnable code aligned with this guide item and goal",
      answerNotes: ["optional string"]
    },
    suggestedSkills: ["SkillCardInput[]"]
  };
}

export function detailPackOutputShape() {
  return {
    details: [
      {
        itemId: "string",
        mode: "detail|more|answer",
        depth: "number",
        purpose: "string",
        howToUse: "string",
        techniques: ["string"],
        caution: ["string"],
        commentSkeleton: ["string"],
        tinyExample: "string",
        practiceTasks: ["string"],
        deeperHints: ["string"],
        completeCode: "optional string; required when mode is answer; complete runnable code aligned with this guide item and goal",
        answerNotes: ["optional string"]
      }
    ],
    suggestedSkills: ["SkillCardInput[]"]
  };
}

export function detailBatchOutputShape() {
  return {
    packs: [
      {
        itemId: "string; must match one of the guide item ids",
        details: detailPackOutputShape().details,
        suggestedSkills: ["optional SkillCardInput[]"]
      }
    ],
    suggestedSkills: ["SkillCardInput[]"],
    fallbackReason: "optional string; only when some item cannot fit in the response"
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
