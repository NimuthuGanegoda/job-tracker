import { useState } from "react";
import { KeyRound } from "lucide-react";
import api from "../api/client";
import toast from "react-hot-toast";

const inputClass =
  "w-full p-2.5 rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark focus:outline-none focus:ring-2 focus:ring-accent";

function validate({ hasPassword, currentPassword, newPassword, confirmPassword }) {
  const errors = {};

  if (hasPassword && !currentPassword) {
    errors.currentPassword = "Current password is required";
  }
  if (!newPassword) {
    errors.newPassword = "New password is required";
  } else if (newPassword.length < 8) {
    errors.newPassword = "Password must be at least 8 characters";
  } else if (!/[A-Z]/.test(newPassword)) {
    errors.newPassword = "Password must contain an uppercase letter";
  } else if (!/[a-z]/.test(newPassword)) {
    errors.newPassword = "Password must contain a lowercase letter";
  } else if (!/[0-9]/.test(newPassword)) {
    errors.newPassword = "Password must contain a number";
  } else if (hasPassword && newPassword === currentPassword) {
    errors.newPassword = "Choose a password different from your current one";
  }
  if (newPassword !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match";
  }

  return errors;
}

function ChangePasswordForm({ hasPassword = true }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = validate({ hasPassword, currentPassword, newPassword, confirmPassword });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await api.put("/users/me/password", {
        ...(hasPassword ? { currentPassword } : {}),
        newPassword,
      });
      toast.success(hasPassword ? "Password updated" : "Password set — you can now sign in with email too");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      const message = err.response?.data?.error || "Failed to update password";
      setErrors({ form: message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {!hasPassword && (
        <p className="text-xs text-muted dark:text-muted-dark">
          Your account was created with Google Sign-In. Set a password to also sign in with your email.
        </p>
      )}

      {hasPassword && (
        <div>
          <label className="text-sm font-medium block mb-1.5" htmlFor="current-password">
            Current password
          </label>
          <input
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              setErrors((prev) => ({ ...prev, currentPassword: "", form: "" }));
            }}
            className={inputClass}
          />
          {errors.currentPassword && <p className="text-xs text-red-500 mt-1">{errors.currentPassword}</p>}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium block mb-1.5" htmlFor="new-password">
            New password
          </label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setErrors((prev) => ({ ...prev, newPassword: "", form: "" }));
            }}
            className={inputClass}
          />
          {errors.newPassword && <p className="text-xs text-red-500 mt-1">{errors.newPassword}</p>}
        </div>
        <div>
          <label className="text-sm font-medium block mb-1.5" htmlFor="confirm-password">
            Confirm new password
          </label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setErrors((prev) => ({ ...prev, confirmPassword: "", form: "" }));
            }}
            className={inputClass}
          />
          {errors.confirmPassword && (
            <p className="text-xs text-red-500 mt-1">{errors.confirmPassword}</p>
          )}
        </div>
      </div>

      <p className="text-xs text-muted dark:text-muted-dark">
        At least 8 characters with an uppercase letter, a lowercase letter, and a number.
      </p>

      {errors.form && <p className="text-sm text-red-500">{errors.form}</p>}

      <button
        type="submit"
        disabled={saving}
        className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white px-4 py-2.5 rounded-lg font-medium disabled:opacity-50"
      >
        <KeyRound size={16} />
        {saving ? "Saving..." : hasPassword ? "Update Password" : "Set Password"}
      </button>
    </form>
  );
}

export default ChangePasswordForm;
