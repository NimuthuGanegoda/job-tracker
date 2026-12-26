import { useRef, useState } from "react";
import { FileSpreadsheet, Upload, Download, X, CheckCircle2, AlertTriangle } from "lucide-react";
import api from "../api/client";
import toast from "react-hot-toast";

const TEMPLATE_CSV = [
  "Company,Role,Status,Date Applied,Follow-up Date,Link,Tags,Notes",
  "Acme,Frontend Intern,Applied,2026-01-15,2026-02-01,https://acme.com/jobs,Remote;Referral,Applied through a referral",
].join("\n");

function ImportApplicationsModal({ open, onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  if (!open) return null;

  const handleClose = () => {
    if (submitting) return;
    setFile(null);
    setResult(null);
    onClose();
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "jobtrack-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) return;

    setSubmitting(true);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await api.post("/applications/import", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setResult(res.data);
      if (res.data.created > 0) {
        toast.success(
          `Imported ${res.data.created} application${res.data.created === 1 ? "" : "s"}`
        );
        onImported?.();
      } else {
        toast.error("No applications were imported");
      }
    } catch (err) {
      toast.error(err.response?.data?.error || "Import failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" onClick={handleClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface dark:bg-surface-dark border border-border-subtle dark:border-border-subtle-dark p-5 rounded-xl space-y-4 w-full max-w-lg"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-lg flex items-center gap-2">
              <FileSpreadsheet size={18} className="text-accent" /> Import applications
            </h2>
            <p className="text-xs text-muted dark:text-muted-dark mt-1">
              Upload a CSV with Company and Role columns. Status, dates, link, tags, and notes are optional.
            </p>
          </div>
          <button type="button" onClick={handleClose} className="text-muted dark:text-muted-dark">
            <X size={18} />
          </button>
        </div>

        <button
          type="button"
          onClick={downloadTemplate}
          className="flex items-center gap-1.5 text-sm text-accent hover:underline"
        >
          <Download size={14} /> Download CSV template
        </button>

        <label
          className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-border-subtle dark:border-border-subtle-dark rounded-xl p-6 cursor-pointer hover:border-accent transition-colors"
        >
          <Upload size={22} className="text-accent" />
          <span className="text-sm font-medium">
            {file ? file.name : "Choose a CSV file"}
          </span>
          <span className="text-xs text-muted dark:text-muted-dark">Up to 500 rows, 1MB max</span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              setFile(e.target.files[0] || null);
              setResult(null);
            }}
            className="hidden"
          />
        </label>

        {result && (
          <div className="rounded-lg border border-border-subtle dark:border-border-subtle-dark p-3 space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle2 size={16} className="text-green-500" />
              <span>
                {result.created} imported · {result.skipped} skipped
              </span>
            </div>
            {result.errors?.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium flex items-center gap-1.5 text-yellow-500">
                  <AlertTriangle size={13} /> Rows that need attention
                </p>
                <ul className="text-xs text-muted dark:text-muted-dark space-y-0.5 max-h-32 overflow-y-auto">
                  {result.errors.map((error) => (
                    <li key={`${error.row}-${error.message}`}>
                      Row {error.row}: {error.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={!file || submitting}
            className="bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            {submitting ? "Importing..." : "Import"}
          </button>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="bg-elevated dark:bg-elevated-dark hover:opacity-80 px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            {result ? "Done" : "Cancel"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default ImportApplicationsModal;
