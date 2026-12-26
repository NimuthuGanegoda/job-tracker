import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, X } from "lucide-react";
import api from "../api/client";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";

function DeleteAccountModal({ hasPassword, onClose }) {
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const { logout } = useAuth();
  const navigate = useNavigate();

  const canDelete = confirmText === "DELETE" && (!hasPassword || password.length > 0);

  const handleDelete = async (e) => {
    e.preventDefault();
    if (!canDelete) return;

    setDeleting(true);
    setError("");
    try {
      await api.delete("/users/me", {
        data: { confirm: confirmText, ...(hasPassword ? { password } : {}) },
      });
      toast.success("Your account has been deleted");
      logout();
      navigate("/signup", { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || "Failed to delete account");
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50"
      onClick={deleting ? undefined : onClose}
    >
      <form
        onSubmit={handleDelete}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface dark:bg-surface-dark border border-red-500/40 p-5 rounded-xl space-y-3 w-full max-w-md"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-semibold text-lg flex items-center gap-2 text-red-500">
            <AlertTriangle size={18} /> Delete account
          </h2>
          <button type="button" onClick={onClose} disabled={deleting} className="text-muted dark:text-muted-dark">
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-muted dark:text-muted-dark">
          This permanently deletes your profile, applications, notes, attachments, contacts, and
          notifications. It cannot be undone. Export your data first if you want a copy.
        </p>

        {hasPassword && (
          <div>
            <label className="text-sm font-medium block mb-1.5" htmlFor="delete-password">
              Password
            </label>
            <input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-2.5 rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>
        )}

        <div>
          <label className="text-sm font-medium block mb-1.5" htmlFor="delete-confirm">
            Type <span className="font-mono">DELETE</span> to confirm
          </label>
          <input
            id="delete-confirm"
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className="w-full p-2.5 rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark focus:outline-none focus:ring-2 focus:ring-red-500"
          />
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-2 pt-1">
          <button
            type="submit"
            disabled={!canDelete || deleting}
            className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            {deleting ? "Deleting..." : "Delete my account"}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="bg-elevated dark:bg-elevated-dark hover:opacity-80 px-4 py-2 rounded-lg font-medium disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

export default DeleteAccountModal;
