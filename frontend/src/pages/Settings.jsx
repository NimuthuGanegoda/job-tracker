import { useEffect, useRef, useState } from "react";
import { Save, Bell, Camera, ShieldCheck, Database, Download, Trash2 } from "lucide-react";
import api from "../api/client";
import AppShell from "../components/AppShell";
import toast from "react-hot-toast";
import heic2any from "heic2any";
import { useAuth } from "../context/AuthContext";
import AvatarCropModal from "../components/AvatarCropModal";
import ChangePasswordForm from "../components/ChangePasswordForm";
import DeleteAccountModal from "../components/DeleteAccountModal";

const inputClass =
  "w-full p-2.5 rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark focus:outline-none focus:ring-2 focus:ring-accent";

function Settings() {
  const [profile, setProfile] = useState({
    name: "",
    targetRole: "",
    weeklyGoal: 5,
    remindersEnabled: true,
    avatarUrl: "",
    hasPassword: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { updateUser } = useAuth();
  const [cropSrc, setCropSrc] = useState(null);
  const [viewingAvatar, setViewingAvatar] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileSelect = async (e) => {
    let file = e.target.files[0];
    if (!file) return;

    const isHeic =
      file.type === "image/heic" ||
      file.type === "image/heif" ||
      file.name.toLowerCase().endsWith(".heic") ||
      file.name.toLowerCase().endsWith(".heif");

    if (isHeic) {
      try {
        const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
        file = new File([converted], file.name.replace(/\.(heic|heif)$/i, ".jpg"), {
          type: "image/jpeg",
        });
      } catch {
        toast.error("Couldn't process that HEIC image");
        e.target.value = "";
        return;
      }
    }

    const reader = new FileReader();
    reader.onload = () => setCropSrc(reader.result);
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleCropped = async (blob) => {
    setCropSrc(null);
    setUploadingAvatar(true);
    const formData = new FormData();
    formData.append("avatar", blob, "avatar.jpg");
    try {
      const res = await api.post("/users/me/avatar", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setProfile(res.data);
      updateUser({ avatarUrl: res.data.avatarUrl, name: res.data.name });
      toast.success("Profile picture updated");
    } catch {
      toast.error("Failed to upload picture");
    } finally {
      setUploadingAvatar(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    api.get("/users/me").then((res) => {
      if (!ignore) setProfile(res.data);
      if (!ignore) setLoading(false);
    });
    return () => {
      ignore = true;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put("/users/me", profile);
      updateUser({ name: profile.name });
      toast.success("Profile updated");
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const res = await api.get("/users/me/export", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `jobtrack-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.URL.revokeObjectURL(url);
      toast.success("Data exported");
    } catch {
      toast.error("Failed to export data");
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <p className="text-muted dark:text-muted-dark">Loading...</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-lg">
        <h1 className="text-2xl font-bold mb-1">Settings</h1>
        <p className="text-sm text-muted dark:text-muted-dark mb-6">
          Personalize your job search profile
        </p>

        <div className="flex items-center gap-4 mb-6">
          <div className="relative">
            <button
              onClick={() => profile.avatarUrl && setViewingAvatar(true)}
              className={profile.avatarUrl ? "cursor-pointer" : "cursor-default"}
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt="Profile"
                  className="w-16 h-16 rounded-full object-cover border border-border-subtle dark:border-border-subtle-dark"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-elevated dark:bg-elevated-dark flex items-center justify-center text-xl font-semibold text-muted dark:text-muted-dark border border-border-subtle dark:border-border-subtle-dark">
                  {profile.name?.[0]?.toUpperCase() || profile.email?.[0]?.toUpperCase() || "?"}
                </div>
              )}
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              className="absolute -bottom-1 -right-1 bg-accent hover:bg-accent-hover text-white p-1.5 rounded-full disabled:opacity-50"
            >
              <Camera size={12} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>
          <div>
            <p className="text-sm font-medium">Profile Picture</p>
            <p className="text-xs text-muted dark:text-muted-dark">
              {uploadingAvatar ? "Uploading..." : "JPG, PNG, WEBP or HEIC, max 10MB"}
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="text-sm font-medium block mb-1.5">Name</label>
            <input
              type="text"
              value={profile.name || ""}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              placeholder="Your name"
              className={inputClass}
            />
          </div>

          <div>
            <label className="text-sm font-medium block mb-1.5">Target Role</label>
            <input
              type="text"
              value={profile.targetRole || ""}
              onChange={(e) => setProfile({ ...profile, targetRole: e.target.value })}
              placeholder="e.g. Software Engineer Intern"
              className={inputClass}
            />
          </div>

          <div>
            <label className="text-sm font-medium block mb-1.5">Weekly Application Goal</label>
            <input
              type="number"
              min="1"
              max="100"
              value={profile.weeklyGoal}
              onChange={(e) => setProfile({ ...profile, weeklyGoal: e.target.value })}
              className={inputClass}
            />
            <p className="text-xs text-muted dark:text-muted-dark mt-1">
              Used to track your weekly progress on the dashboard
            </p>
          </div>

          <div className="pt-3 border-t border-border-subtle dark:border-border-subtle-dark">
            <h2 className="text-sm font-semibold mb-2 flex items-center gap-2">
              <Bell size={16} className="text-accent" /> Notification Preferences
            </h2>
            <div className="flex items-center justify-between p-3 rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark">
              <div>
                <p className="text-sm font-medium">Date Reminder Notifications</p>
                <p className="text-xs text-muted dark:text-muted-dark">
                  Receive automatic reminders 7 days and 1 day before application follow-up dates
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer flex-shrink-0 ml-4">
                <input
                  type="checkbox"
                  checked={profile.remindersEnabled ?? true}
                  onChange={(e) => setProfile({ ...profile, remindersEnabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-surface dark:bg-surface-dark peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent border border-border-subtle dark:border-border-subtle-dark"></div>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 bg-accent hover:bg-accent-hover text-white px-4 py-2.5 rounded-lg font-medium disabled:opacity-50"
          >
            <Save size={16} />
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>

        <section className="mt-8 pt-6 border-t border-border-subtle dark:border-border-subtle-dark">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <ShieldCheck size={16} className="text-accent" /> Password
          </h2>
          <ChangePasswordForm hasPassword={profile.hasPassword !== false} />
        </section>

        <section className="mt-8 pt-6 border-t border-border-subtle dark:border-border-subtle-dark">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Database size={16} className="text-accent" /> Data & Privacy
          </h2>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4 p-3 rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark">
              <div>
                <p className="text-sm font-medium">Export your data</p>
                <p className="text-xs text-muted dark:text-muted-dark">
                  Download a JSON copy of your profile, applications, notes, contacts, and notifications
                </p>
              </div>
              <button
                onClick={handleExportData}
                disabled={exporting}
                className="flex items-center gap-2 bg-surface dark:bg-surface-dark border border-border-subtle dark:border-border-subtle-dark px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-50 flex-shrink-0"
              >
                <Download size={14} /> {exporting ? "Exporting..." : "Export"}
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 p-3 rounded-lg bg-red-500/5 border border-red-500/30">
              <div>
                <p className="text-sm font-medium text-red-500">Delete account</p>
                <p className="text-xs text-muted dark:text-muted-dark">
                  Permanently remove your account and all tracked data
                </p>
              </div>
              <button
                onClick={() => setDeleteOpen(true)}
                className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-medium flex-shrink-0"
              >
                <Trash2 size={14} /> Delete
              </button>
            </div>
          </div>
        </section>
      </div>

      {cropSrc && (
        <AvatarCropModal
          imageSrc={cropSrc}
          onClose={() => setCropSrc(null)}
          onCropped={handleCropped}
        />
      )}
      {viewingAvatar && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={() => setViewingAvatar(false)}
        >
          <img src={profile.avatarUrl} alt="Profile" className="max-w-sm max-h-[80vh] rounded-lg object-contain" />
        </div>
      )}
      {deleteOpen && (
        <DeleteAccountModal
          hasPassword={profile.hasPassword !== false}
          onClose={() => setDeleteOpen(false)}
        />
      )}
    </AppShell>
  );
}

export default Settings;
