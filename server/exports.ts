import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import type {
  JobRecord,
  ScreeningResultWithCandidate,
} from "../src/types/app.ts";

function safeCell(value: string | number): string | number {
  if (typeof value === "number") return value;
  const str = String(value ?? "");
  // Guard Excel/Sheets against formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export async function generateJobExcelBuffer(
  job: JobRecord,
  rows: ScreeningResultWithCandidate[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "MeritLedger";
  wb.created = new Date();

  // Sheet 1: Candidate Ranking
  const rankSheet = wb.addWorksheet("Candidate Ranking");
  rankSheet.columns = [
    { header: "Rank", key: "rank", width: 8 },
    { header: "Candidate", key: "candidate", width: 26 },
    { header: "Email", key: "email", width: 28 },
    { header: "Mobile", key: "mobile", width: 18 },
    { header: "City", key: "city", width: 18 },
    { header: "State", key: "state", width: 16 },
    { header: "Country", key: "country", width: 16 },
    { header: "Experience", key: "experience", width: 16 },
    { header: "Relevant Exp", key: "relExp", width: 16 },
    { header: "Must-Have Match %", key: "mustHave", width: 18 },
    { header: "Good-to-Have %", key: "goodToHave", width: 16 },
    { header: "Overall Score %", key: "overall", width: 16 },
    { header: "Classification", key: "classification", width: 18 },
    { header: "All Mandatory Met", key: "mandatoryMet", width: 18 },
    { header: "Recommendation", key: "recommendation", width: 18 },
    { header: "Missing Mandatory", key: "missing", width: 34 },
  ];

  const headerRow = rankSheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F2942" },
  };

  for (const item of rows) {
    rankSheet.addRow({
      rank: item.result.rank,
      candidate: safeCell(item.candidate.fullName),
      email: safeCell(item.candidate.email),
      mobile: safeCell(item.candidate.mobileNumber),
      city: safeCell(item.candidate.city),
      state: safeCell(item.candidate.state),
      country: safeCell(item.candidate.country),
      experience: safeCell(item.candidate.totalExperience),
      relExp: safeCell(item.candidate.relevantExperience),
      mustHave: item.result.mustHaveMatchPercent,
      goodToHave: item.result.goodToHaveMatchPercent,
      overall: item.result.overallScore,
      classification: safeCell(item.result.classification),
      mandatoryMet: item.result.meetsAllMandatory ? "Yes" : "No (Flagged)",
      recommendation: safeCell(item.result.recommendation),
      missing: safeCell(item.result.missingMandatoryRequirements.join("; ") || "None"),
    });
  }

  // Sheet 2: Skills Comparison
  const skillSheet = wb.addWorksheet("Skills Comparison");
  skillSheet.columns = [
    { header: "Candidate", key: "candidate", width: 24 },
    { header: "Requirement", key: "requirement", width: 30 },
    { header: "Category", key: "category", width: 14 },
    { header: "Importance", key: "importance", width: 12 },
    { header: "Evidence Type", key: "evidenceType", width: 16 },
    { header: "Match Status", key: "status", width: 16 },
    { header: "Resume Evidence", key: "evidence", width: 52 },
  ];
  const sHeader = skillSheet.getRow(1);
  sHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
  sHeader.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F2942" },
  };

  for (const item of rows) {
    for (const row of item.result.skillsComparison) {
      skillSheet.addRow({
        candidate: safeCell(item.candidate.fullName),
        requirement: safeCell(row.requirement),
        category: safeCell(row.category),
        importance: safeCell(row.importance),
        evidenceType: safeCell(row.evidenceType),
        status: safeCell(row.matchStatus),
        evidence: safeCell(row.candidateEvidence),
      });
    }
  }

  // Sheet 3: Job Rubric Summary
  const jdSheet = wb.addWorksheet("Job Rubric");
  jdSheet.columns = [
    { header: "Field", key: "field", width: 28 },
    { header: "Value", key: "value", width: 64 },
  ];
  jdSheet.getRow(1).font = { bold: true };
  jdSheet.addRow({ field: "Job Title", value: safeCell(job.title) });
  jdSheet.addRow({ field: "Minimum Experience", value: safeCell(job.minYearsExperience) });
  jdSheet.addRow({ field: "Location Requirement", value: safeCell(job.locationRequirement) });
  jdSheet.addRow({ field: "Work Authorization", value: safeCell(job.workAuthorization) });
  jdSheet.addRow({
    field: "Domain Experience",
    value: safeCell(job.domainExperience.join(", ") || "Not Provided"),
  });
  jdSheet.addRow({
    field: "Required Certifications",
    value: safeCell(job.requiredCertifications.join(", ") || "Not Provided"),
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generateJobPdfBuffer(
  job: JobRecord,
  rows: ScreeningResultWithCandidate[]
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).fillColor("#0F2942").text("MeritLedger — Candidate Shortlist Report");
    doc.moveDown(0.3);
    doc.fontSize(12).fillColor("#334155").text(`Role: ${job.title}`);
    doc
      .fontSize(9)
      .fillColor("#64748B")
      .text(
        `Generated: ${new Date().toLocaleString()}  ·  Candidates Evaluated: ${rows.length}  ·  Min Experience: ${job.minYearsExperience}`
      );
    doc.moveDown(1);

    doc
      .fontSize(11)
      .fillColor("#0F172A")
      .text("Ranked Candidate Summary", { underline: true });
    doc.moveDown(0.5);

    if (rows.length === 0) {
      doc.fontSize(10).fillColor("#64748B").text("No candidates have been screened for this role yet.");
    } else {
      for (const item of rows) {
        const c = item.candidate;
        const r = item.result;

        doc
          .fontSize(11)
          .fillColor("#0F2942")
          .text(`#${r.rank}  ${c.fullName} — ${r.overallScore}% (${r.classification})`);
        doc
          .fontSize(9)
          .fillColor("#475569")
          .text(
            `Location: ${c.city !== "Not Provided" ? c.city : c.currentLocation}  ·  Exp: ${c.totalExperience} (Relevant: ${c.relevantExperience})  ·  Must-Have: ${r.mustHaveMatchPercent}%  ·  Status: ${r.recommendation}`
          );
        if (!r.meetsAllMandatory) {
          doc
            .fontSize(8.5)
            .fillColor("#B45309")
            .text(`Flagged — Missing mandatory evidence: ${r.missingMandatoryRequirements.join(", ")}`);
        }
        doc
          .fontSize(9)
          .fillColor("#334155")
          .text(`Rationale: ${r.recommendationRationale}`);
        doc.moveDown(0.75);

        if (doc.y > 720) {
          doc.addPage();
        }
      }
    }

    doc.moveDown(1);
    doc
      .fontSize(8)
      .fillColor("#64748B")
      .text(
        "Notice: Resume information represents unverified candidate claims. Missing evidence is marked Not Evidenced rather than assumed absent. Final hiring decisions remain with the human recruiter."
      );

    doc.end();
  });
}

export async function generateCandidatePdfBuffer(
  job: JobRecord,
  item: ScreeningResultWithCandidate
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const c = item.candidate;
    const r = item.result;

    doc.fontSize(18).fillColor("#0F2942").text(c.fullName);
    doc
      .fontSize(10)
      .fillColor("#475569")
      .text(`${c.currentDesignation}  ·  Role Evaluated: ${job.title}`);
    doc
      .fontSize(10)
      .fillColor("#0F172A")
      .text(
        `Overall Score: ${r.overallScore}% (${r.classification})  ·  Must-Have: ${r.mustHaveMatchPercent}%  ·  Recommendation: ${r.recommendation}`
      );
    doc.moveDown(0.8);

    doc.fontSize(11).fillColor("#0F2942").text("Candidate Details", { underline: true });
    doc.moveDown(0.25);
    doc.fontSize(9).fillColor("#334155");
    doc.text(`Email: ${c.email}  ·  Mobile: ${c.mobileNumber}`);
    doc.text(
      `Location: ${c.currentLocation} | Area: ${c.areaLocality} | City: ${c.city} | District: ${c.district} | State: ${c.state} | Country: ${c.country}`
    );
    doc.text(`Total Experience: ${c.totalExperience}  ·  Relevant Experience: ${c.relevantExperience}`);
    doc.text(`Domain Experience: ${c.domainExperience.join(", ") || "Not Provided"}`);
    doc.text(`Education: ${c.education.join("; ") || "Not Provided"}`);
    doc.text(`Certifications: ${c.certifications.join("; ") || "Not Provided"}`);
    doc.text(`Location Match: ${r.locationMatchStatus}`);
    doc.moveDown(0.8);

    doc.fontSize(11).fillColor("#0F2942").text("Weighted Scoring Breakdown", { underline: true });
    doc.moveDown(0.25);
    for (const b of r.criteriaBreakdown) {
      doc
        .fontSize(9)
        .fillColor("#0F172A")
        .text(`${b.label} (${b.weight}%): ${b.score}%  (${b.weightedPoints.toFixed(1)} pts)`);
      doc.fontSize(8.5).fillColor("#475569").text(`   ${b.evidenceSummary}`);
    }
    doc.moveDown(0.8);

    if (r.strengths.length > 0) {
      doc.fontSize(11).fillColor("#0F2942").text("Key Strengths", { underline: true });
      doc.moveDown(0.2);
      for (const s of r.strengths) {
        doc.fontSize(9).fillColor("#334155").text(`• ${s.point}: ${s.evidence}`);
      }
      doc.moveDown(0.6);
    }

    if (r.skillGaps.length > 0) {
      doc.fontSize(11).fillColor("#0F2942").text("Skill Gaps & Flags", { underline: true });
      doc.moveDown(0.2);
      for (const g of r.skillGaps) {
        doc.fontSize(9).fillColor("#B45309").text(`• ${g.item} (${g.gapType}): ${g.details}`);
      }
      doc.moveDown(0.6);
    }

    doc.fontSize(11).fillColor("#0F2942").text("Recruiter Recommendation", { underline: true });
    doc.moveDown(0.2);
    doc.fontSize(10).fillColor("#0F172A").text(r.recommendation);
    doc.fontSize(9).fillColor("#334155").text(r.recommendationRationale);
    doc.moveDown(0.6);

    if (r.interviewQuestions.length > 0) {
      if (doc.y > 650) doc.addPage();
      doc.fontSize(11).fillColor("#0F2942").text("Suggested Interview Questions", { underline: true });
      doc.moveDown(0.2);
      r.interviewQuestions.forEach((q, idx) => {
        if (doc.y > 720) doc.addPage();
        doc
          .fontSize(9)
          .fillColor("#0F172A")
          .text(`${idx + 1}. [${q.type} · ${q.focusArea}] ${q.question}`);
        doc.fontSize(8.5).fillColor("#64748B").text(`   Purpose: ${q.purpose}`);
      });
    }

    doc.end();
  });
}

export function generateJobCsv(rows: ScreeningResultWithCandidate[]): string {
  const esc = (v: string | number) => {
    const s = String(safeCell(v));
    return `"${s.replace(/"/g, '""')}"`;
  };
  const headers = [
    "Rank",
    "Candidate",
    "Location",
    "City",
    "State",
    "Country",
    "Experience",
    "Relevant Experience",
    "Must-Have Match %",
    "Overall Score %",
    "Classification",
    "All Mandatory Met",
    "Status",
    "Missing Mandatory",
  ];
  const lines = rows.map((item) =>
    [
      item.result.rank,
      item.candidate.fullName,
      item.candidate.currentLocation,
      item.candidate.city,
      item.candidate.state,
      item.candidate.country,
      item.candidate.totalExperience,
      item.candidate.relevantExperience,
      item.result.mustHaveMatchPercent,
      item.result.overallScore,
      item.result.classification,
      item.result.meetsAllMandatory ? "Yes" : "No",
      item.result.recommendation,
      item.result.missingMandatoryRequirements.join("; "),
    ]
      .map(esc)
      .join(",")
  );
  return [headers.map(esc).join(","), ...lines].join("\n");
}
