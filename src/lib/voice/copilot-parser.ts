import type {
  ParsedVoiceCommand,
  PrescriptionItemDTO,
  VoiceScopeMode,
} from "@/lib/doctor-types";

const ALLERGY_CLASS_SYNONYMS: Array<[string, string[]]> = [
  ["penicillin", ["amoxicillin", "ampicillin", "augmentin", "piperacillin"]],
  ["sulfa", ["sulfamethoxazole", "cotrimoxazole", "bactrim", "septran"]],
  ["nsaid", ["ibuprofen", "diclofenac", "naproxen", "ketorolac", "aspirin"]],
  ["cephalosporin", ["cefixime", "ceftriaxone", "cefuroxime", "cephalexin"]],
  ["fluoroquinolone", ["ciprofloxacin", "levofloxacin", "ofloxacin"]],
];

export function detectAllergyConflict(
  medicineName: string,
  allergies: string[]
): string | null {
  if (!allergies.length) return null;
  const med = medicineName.trim().toLowerCase();
  if (!med) return null;

  for (const rawAllergy of allergies) {
    const allergy = rawAllergy.trim().toLowerCase();
    if (!allergy) continue;
    if (med.includes(allergy) || allergy.includes(med)) {
      return `Patient has a recorded allergy to "${rawAllergy}".`;
    }
    for (const [classKey, members] of ALLERGY_CLASS_SYNONYMS) {
      if (
        allergy.includes(classKey) &&
        members.some((m) => med.includes(m))
      ) {
        return `${medicineName} belongs to the ${classKey} class (listed allergy: "${rawAllergy}").`;
      }
    }
  }
  return null;
}

function normalizeUnit(raw: string, fallback = "mg"): string {
  const clean = raw.trim().replace(/\s+/g, "");
  if (/[a-z]/i.test(clean)) return clean;
  return `${clean} ${fallback}`;
}

export function stripWakeWordPrefix(transcript: string): {
  wakeTriggered: boolean;
  remainder: string;
} {
  const trimmed = transcript.trim();
  const wakeRegex = /^(?:hello|hey|only|hi|ok|okay)?\s*,?\s*n[ie]k[oa]\b[\s,:-]*/i;
  const match = trimmed.match(wakeRegex);
  if (!match) {
    return { wakeTriggered: false, remainder: trimmed };
  }
  return {
    wakeTriggered: true,
    remainder: trimmed.slice(match[0].length).trim(),
  };
}

export function parseClinicalVoiceCommand(params: {
  transcript: string;
  preferredScope: VoiceScopeMode;
  activePatientName?: string | null;
  patientAllergies?: string[];
  activeMedications?: PrescriptionItemDTO[];
}): ParsedVoiceCommand {
  const { remainder } = stripWakeWordPrefix(params.transcript);
  const text = remainder.trim();
  const lower = text.toLowerCase();
  const allergies = params.patientAllergies ?? [];
  const meds = params.activeMedications ?? [];

  if (!text) {
    return {
      matched: false,
      transcript: params.transcript,
      scope: params.preferredScope,
      confidence: 0,
      allergyConflict: null,
      action: null,
      hint: "Speak a clinical instruction or navigation request.",
    };
  }

  // 1. Cancel command always wins
  if (/^(?:cancel|stop|abort|never\s*mind|close\s+voice)$/i.test(lower)) {
    return {
      matched: true,
      transcript: text,
      scope: params.preferredScope,
      confidence: 1,
      allergyConflict: null,
      action: {
        kind: "CANCEL_VOICE",
        scope: params.preferredScope,
        summary: "Cancel voice command and return to idle.",
      },
      hint: "Canceled cleanly.",
    };
  }

  // 2. Global Queue transitions
  if (
    /\b(?:next\s+patient|call\s+next|move\s+next|advance\s+queue)\b/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      transcript: text,
      scope: "GLOBAL",
      confidence: 0.96,
      allergyConflict: null,
      action: {
        kind: "QUEUE_ACTION",
        scope: "GLOBAL",
        action: "NEXT",
        summary: "Complete current consultation and advance to the next patient.",
      },
      hint: "Queue action: Next patient",
    };
  }

  if (
    /\b(?:previous\s+patient|prev\s+patient|reopen\s+previous|go\s+back\s+patient)\b/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      transcript: text,
      scope: "GLOBAL",
      confidence: 0.95,
      allergyConflict: null,
      action: {
        kind: "QUEUE_ACTION",
        scope: "GLOBAL",
        action: "PREVIOUS",
        summary: "Pause current chart and reopen previous completed consultation.",
      },
      hint: "Queue action: Previous patient",
    };
  }

  if (
    /\b(?:start\s+(?:consultation|queue|first|consult)|begin\s+queue)\b/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      transcript: text,
      scope: "GLOBAL",
      confidence: 0.95,
      allergyConflict: null,
      action: {
        kind: "QUEUE_ACTION",
        scope: "GLOBAL",
        action: "START",
        summary: "Start consultation with the next waiting patient.",
      },
      hint: "Queue action: Start consultation",
    };
  }

  if (
    /\b(?:complete\s+(?:consultation|visit|consult)|finish\s+(?:consultation|visit))\b/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      transcript: text,
      scope: "GLOBAL",
      confidence: 0.93,
      allergyConflict: null,
      action: {
        kind: "QUEUE_ACTION",
        scope: "GLOBAL",
        action: "COMPLETE",
        summary: "Mark current patient consultation completed.",
      },
      hint: "Queue action: Complete visit",
    };
  }

  // 3. Global Open Patient / Navigate Section
  const navMatch = lower.match(
    /\b(?:go\s+to|open|show|switch\s+to)\s+(?:the\s+)?(consult|queue|patients?|schedule|services|team|staff|wallet|billing|plan|waiting\s+room|tv)\b/i
  );
  if (navMatch) {
    const word = navMatch[1].toLowerCase();
    const section = word.includes("patient")
      ? "patients"
      : word.includes("schedule") || word.includes("service")
        ? "schedule"
        : word.includes("team") || word.includes("staff")
          ? "team"
          : word.includes("wallet") ||
              word.includes("billing") ||
              word.includes("plan")
            ? "wallet"
            : word.includes("waiting") || word.includes("tv")
              ? "tv"
              : "consult";

    return {
      matched: true,
      transcript: text,
      scope: "GLOBAL",
      confidence: 0.92,
      allergyConflict: null,
      action: {
        kind: "NAVIGATE_VIEW",
        scope: "GLOBAL",
        section,
        summary: `Switch dashboard screen to ${section}.`,
      },
      hint: `Navigate to ${section}`,
    };
  }

  const openPatientMatch = text.match(
    /(?:open|load|pull\s+up|find|show)\s+(?:patient\s+)?([A-Za-z]+(?:\s+[A-Za-z]+)?)(?:'s)?\s+(?:profile|chart|record|history)\b/i
  );
  if (openPatientMatch) {
    const query = openPatientMatch[1].trim();
    return {
      matched: true,
      transcript: text,
      scope: "GLOBAL",
      confidence: 0.9,
      allergyConflict: null,
      action: {
        kind: "OPEN_PATIENT_BY_NAME",
        scope: "GLOBAL",
        patientQuery: query,
        summary: `Search and open chart for "${query}".`,
      },
      hint: `Global lookup: ${query}`,
    };
  }

  // 4. Patient-scoped Dosage Adjustment (e.g. "Decrease dosage of Metformin from 500 to 200")
  const doseRegexA =
    /(?:decrease|reduce|lower|increase|raise|change|update|set|adjust)\s+(?:the\s+)?(?:dose|dosage)\s+(?:of\s+)?([A-Za-z0-9\- ]{2,36}?)\s+(?:from\s+([0-9]+(?:\.[0-9]+)?\s*(?:mg|mcg|g|ml|iu|tabs?)?)\s+)?(?:to|as)\s+([0-9]+(?:\.[0-9]+)?\s*(?:mg|mcg|g|ml|iu|tabs?)?)/i;
  const doseRegexB =
    /(?:decrease|reduce|lower|increase|raise|change|update|set|adjust)\s+([A-Za-z][A-Za-z0-9\-]{2,28})\s+(?:from\s+)?([0-9]+(?:\.[0-9]+)?\s*(?:mg|mcg|g|ml|iu)?)\s+(?:to|->)\s+([0-9]+(?:\.[0-9]+)?\s*(?:mg|mcg|g|ml|iu)?)/i;

  const doseMatch = text.match(doseRegexA) ?? text.match(doseRegexB);
  if (doseMatch) {
    const medRaw = doseMatch[1].trim();
    const matchedMed = meds.find((m) =>
      m.medicineName.toLowerCase().includes(medRaw.toLowerCase())
    );
    const medName = matchedMed?.medicineName ?? medRaw;
    const prevDose = doseMatch[2]
      ? normalizeUnit(doseMatch[2])
      : matchedMed?.dosage ?? null;
    const newDose = normalizeUnit(doseMatch[3]);
    const conflict = detectAllergyConflict(medName, allergies);

    return {
      matched: true,
      transcript: text,
      scope: "PATIENT",
      confidence: 0.96,
      allergyConflict: conflict,
      action: {
        kind: "UPDATE_MEDICATION_DOSAGE",
        scope: "PATIENT",
        medicineName: medName,
        previousDosage: prevDose,
        newDosage: newDose,
        frequency: matchedMed?.frequency ?? "Once daily",
        durationDays: matchedMed?.durationDays ?? 30,
        summary: prevDose
          ? `Adjust ${medName} dosage from ${prevDose} to ${newDose}${params.activePatientName ? ` for ${params.activePatientName}` : ""}.`
          : `Set ${medName} dosage to ${newDose}${params.activePatientName ? ` for ${params.activePatientName}` : ""}.`,
      },
      hint: conflict ?? "Ready to update prescription draft",
    };
  }

  // 5. Patient-scoped Add Medication
  const addMedMatch = text.match(
    /(?:add|prescribe|start|give)\s+([A-Za-z][A-Za-z0-9\-]{2,30})(?:\s+([0-9]+(?:\.[0-9]+)?\s*(?:mg|mcg|g|ml|iu|tabs?)))?(?:\s+(once daily|twice daily|thrice daily|od|bd|tds|hs|sos))?(?:\s+(before food|after food|with food|at night))?(?:\s+for\s+(\d+)\s+days?)?/i
  );
  if (addMedMatch) {
    const medName = addMedMatch[1].trim();
    const dosage = addMedMatch[2] ? normalizeUnit(addMedMatch[2]) : "500 mg";
    const freqRaw = (addMedMatch[3] ?? "Twice daily").toLowerCase();
    const frequency =
      freqRaw === "od"
        ? "Once daily"
        : freqRaw === "bd"
          ? "Twice daily"
          : freqRaw === "tds"
            ? "Thrice daily"
            : freqRaw === "hs"
              ? "At bedtime"
              : freqRaw === "sos"
                ? "As needed"
                : addMedMatch[3] ?? "Twice daily";
    const timing = addMedMatch[4] ?? "After food";
    const durationDays = addMedMatch[5] ? Number(addMedMatch[5]) : 5;
    const conflict = detectAllergyConflict(medName, allergies);

    return {
      matched: true,
      transcript: text,
      scope: "PATIENT",
      confidence: 0.91,
      allergyConflict: conflict,
      action: {
        kind: "ADD_PRESCRIPTION_ITEM",
        scope: "PATIENT",
        item: {
          medicineName: medName,
          dosage,
          frequency,
          timing,
          durationDays,
        },
        summary: `Add ${medName} ${dosage} · ${frequency} for ${durationDays}d.`,
      },
      hint: conflict ?? "Staged onto active prescription",
    };
  }

  // 6. Patient-scoped Vitals dictation
  const bpMatch = text.match(
    /(?:bp|blood\s+pressure)\s*(?:is|at|to)?\s*(\d{2,3})\s*(?:\/|over)\s*(\d{2,3})/i
  );
  const pulseMatch = text.match(
    /(?:pulse|heart\s+rate|hr)\s*(?:is|at|to)?\s*(\d{2,3})/i
  );
  const spo2Match = text.match(
    /(?:spo2|oxygen|o2)\s*(?:is|at|to)?\s*(\d{2,3})\s*%?/i
  );
  const tempMatch = text.match(
    /(?:temp|temperature)\s*(?:is|at|to)?\s*(\d{2}(?:\.\d)?)/i
  );
  const weightMatch = text.match(
    /(?:weight)\s*(?:is|at|to)?\s*(\d{2,3}(?:\.\d)?)\s*(?:kg)?/i
  );
  const sugarMatch = text.match(
    /(?:blood\s+sugar|sugar|rbs|glucose)\s*(?:is|at|to)?\s*(\d{2,3})/i
  );

  if (
    bpMatch ||
    pulseMatch ||
    spo2Match ||
    tempMatch ||
    weightMatch ||
    sugarMatch
  ) {
    const parts: string[] = [];
    const payload: Extract<
      ParsedVoiceCommand["action"],
      { kind: "UPDATE_VITALS" }
    > = {
      kind: "UPDATE_VITALS",
      scope: "PATIENT",
      summary: "",
    };

    if (bpMatch) {
      payload.bpSystolic = Number(bpMatch[1]);
      payload.bpDiastolic = Number(bpMatch[2]);
      parts.push(`BP ${payload.bpSystolic}/${payload.bpDiastolic}`);
    }
    if (pulseMatch) {
      payload.pulseBpm = Number(pulseMatch[1]);
      parts.push(`Pulse ${payload.pulseBpm} bpm`);
    }
    if (spo2Match) {
      payload.spo2Pct = Number(spo2Match[1]);
      parts.push(`SpO2 ${payload.spo2Pct}%`);
    }
    if (tempMatch) {
      const rawTemp = Number(tempMatch[1]);
      payload.tempCelsius = rawTemp > 45 ? Number(((rawTemp - 32) * (5 / 9)).toFixed(1)) : rawTemp;
      parts.push(`Temp ${payload.tempCelsius}°C`);
    }
    if (weightMatch) {
      payload.weightKg = Number(weightMatch[1]);
      parts.push(`Wt ${payload.weightKg} kg`);
    }
    if (sugarMatch) {
      payload.bloodSugarMgDl = Number(sugarMatch[1]);
      parts.push(`Sugar ${payload.bloodSugarMgDl} mg/dL`);
    }

    payload.summary = `Record vitals: ${parts.join(" · ")}.`;

    return {
      matched: true,
      transcript: text,
      scope: "PATIENT",
      confidence: 0.94,
      allergyConflict: null,
      action: payload,
      hint: "Vitals extracted for confirmation",
    };
  }

  // 7. Follow-up & SOAP Notes
  const followUpMatch = text.match(/follow[\s-]*up\s+(?:in\s+)?(\d+)\s+days?/i);
  if (followUpMatch) {
    const days = Number(followUpMatch[1]);
    return {
      matched: true,
      transcript: text,
      scope: "PATIENT",
      confidence: 0.9,
      allergyConflict: null,
      action: {
        kind: "APPEND_CLINICAL_NOTE",
        scope: "PATIENT",
        target: "plan",
        text: `Follow up in ${days} days.`,
        followUpDays: days,
        summary: `Schedule follow-up review in ${days} days.`,
      },
      hint: `Follow-up in ${days}d`,
    };
  }

  const noteMatch = text.match(
    /^(?:note|complaint|assessment|plan|diagnosis|subjective)\s*[:,-]?\s*(.+)$/i
  );
  if (noteMatch || text.length >= 6) {
    const lowerPrefix = text.toLowerCase();
    const target = lowerPrefix.startsWith("assessment") ||
      lowerPrefix.startsWith("diagnosis")
      ? "assessment"
      : lowerPrefix.startsWith("plan")
        ? "plan"
        : lowerPrefix.startsWith("complaint")
          ? "chiefComplaint"
          : "subjectiveNotes";
    const bodyText = noteMatch ? noteMatch[1].trim() : text;

    return {
      matched: true,
      transcript: text,
      scope: "PATIENT",
      confidence: noteMatch ? 0.88 : 0.72,
      allergyConflict: null,
      action: {
        kind: "APPEND_CLINICAL_NOTE",
        scope: "PATIENT",
        target,
        text: bodyText,
        summary: `Add to ${target === "chiefComplaint" ? "chief complaint" : target}: "${bodyText}"`,
      },
      hint: "Clinical note ready to confirm",
    };
  }

  return {
    matched: false,
    transcript: text,
    scope: params.preferredScope,
    confidence: 0,
    allergyConflict: null,
    action: null,
    hint: 'Try "Decrease Metformin from 500 to 200", "BP 120/80", or "Next patient".',
  };
}
