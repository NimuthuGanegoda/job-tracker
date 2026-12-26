const prisma = require("../prisma");
const logger = require("../logger");
const { parseCsv } = require("../utils/csv");
const { resolveTags } = require("./tagService");
const { handleApplicationDateChange } = require("./reminderService");

const MAX_ROWS = 500;

const HEADER_ALIASES = {
  company: ["company", "companyname", "employer", "organization", "organisation"],
  role: ["role", "jobtitle", "title", "position"],
  status: ["status", "stage", "pipeline"],
  dateApplied: ["dateapplied", "appliedon", "applieddate", "applicationdate", "date"],
  followUpDate: ["followupdate", "followup", "reminderdate", "nextfollowup"],
  link: ["link", "url", "joblink", "jobposting", "jobpostinglink", "posting"],
  tags: ["tags", "labels", "tag"],
  notes: ["notes", "note", "comment", "comments"],
};

const STATUS_ALIASES = new Map([
  ["applied", "Applied"],
  ["application sent", "Applied"],
  ["submitted", "Applied"],
  ["oa", "OA"],
  ["assessment", "OA"],
  ["online assessment", "OA"],
  ["interview", "Interview"],
  ["interviewing", "Interview"],
  ["phone screen", "Interview"],
  ["screening", "Interview"],
  ["offer", "Offer"],
  ["offered", "Offer"],
  ["accepted", "Offer"],
  ["rejected", "Rejected"],
  ["rejection", "Rejected"],
  ["declined", "Rejected"],
]);

function normalizeHeader(header) {
  return String(header).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function mapHeaders(headerRow) {
  const mapping = {};
  headerRow.forEach((header, index) => {
    const normalized = normalizeHeader(header);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(normalized) && mapping[field] === undefined) {
        mapping[field] = index;
      }
    }
  });
  return mapping;
}

function parseStatus(raw) {
  const value = String(raw || "").trim();
  if (!value) return "Applied";
  return STATUS_ALIASES.get(value.toLowerCase()) || null;
}

function parseDate(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function splitTags(raw) {
  return [
    ...new Set(
      String(raw || "")
        .split(/[;,|]/)
        .map((tag) => tag.trim())
        .filter(Boolean)
    ),
  ].slice(0, 10);
}

/**
 * Imports applications from CSV text for a single user.
 * Returns a summary instead of failing the whole batch on one bad row.
 */
async function importApplicationsFromCsv({ userId, csvText }) {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    const error = new Error("The file needs a header row and at least one data row");
    error.status = 400;
    throw error;
  }

  const mapping = mapHeaders(rows[0]);
  if (mapping.company === undefined || mapping.role === undefined) {
    const error = new Error("CSV must include Company and Role columns");
    error.status = 400;
    throw error;
  }

  const dataRows = rows.slice(1);
  if (dataRows.length > MAX_ROWS) {
    const error = new Error(`A maximum of ${MAX_ROWS} applications can be imported at once`);
    error.status = 400;
    throw error;
  }

  const summary = { created: 0, skipped: 0, errors: [], applicationIds: [] };

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const rowNumber = i + 2;
    const cell = (field) => (mapping[field] === undefined ? "" : (row[mapping[field]] || "").trim());

    const company = cell("company");
    const role = cell("role");

    if (!company || !role) {
      summary.skipped++;
      summary.errors.push({ row: rowNumber, message: "Company and Role are required" });
      continue;
    }

    const status = parseStatus(cell("status"));
    if (!status) {
      summary.skipped++;
      summary.errors.push({
        row: rowNumber,
        message: `Unknown status "${cell("status")}" — use Applied, OA, Interview, Offer or Rejected`,
      });
      continue;
    }

    const dateApplied = parseDate(cell("dateApplied"));
    const followUpDate = parseDate(cell("followUpDate"));

    if (dateApplied === undefined || followUpDate === undefined) {
      summary.skipped++;
      summary.errors.push({ row: rowNumber, message: "Dates must be valid (e.g. 2026-02-14)" });
      continue;
    }

    const link = cell("link");
    if (link && !/^https?:\/\//i.test(link)) {
      summary.skipped++;
      summary.errors.push({ row: rowNumber, message: "Link must start with http:// or https://" });
      continue;
    }

    const tagNames = splitTags(cell("tags"));
    const notes = cell("notes");

    try {
      const tagConnections = await resolveTags(tagNames);
      const application = await prisma.application.create({
        data: {
          company: company.slice(0, 200),
          role: role.slice(0, 200),
          status,
          link: link || null,
          ...(dateApplied ? { dateApplied } : {}),
          followUpDate: followUpDate || null,
          userId,
          ...(tagConnections.length ? { tags: { connect: tagConnections } } : {}),
          ...(notes ? { activityLogs: { create: { content: notes.slice(0, 2000) } } } : {}),
        },
      });

      if (application.followUpDate) {
        handleApplicationDateChange(application.id, application.followUpDate).catch(() => {});
      }

      summary.created++;
      summary.applicationIds.push(application.id);
    } catch (err) {
      logger.error({ err, row: rowNumber, userId }, "Failed to import CSV row");
      summary.skipped++;
      summary.errors.push({ row: rowNumber, message: "Could not save this row" });
    }
  }

  summary.errors = summary.errors.slice(0, 20);
  return summary;
}

module.exports = { importApplicationsFromCsv, MAX_ROWS };
