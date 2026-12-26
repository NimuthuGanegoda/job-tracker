import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../api/client";
import ApplicationCard from "../components/ApplicationCard";
import AddApplicationForm from "../components/AddApplicationForm";
import toast from "react-hot-toast";
import KanbanBoard from "../components/KanbanBoard";
import AnalyticsView from "../components/AnalyticsView";
import { LayoutGrid, List, BarChart3, Download, Upload, Search, X } from "lucide-react";
import CommandPalette from "../components/CommandPalette";
import AppShell from "../components/AppShell";
import WeeklyGoalBar from "../components/ui/WeeklyGoalBar";
import ImportApplicationsModal from "../components/ImportApplicationsModal";
import { APPLICATION_STATUSES } from "../constants/statuses";
import { useOnboarding } from "../context/OnboardingContext";
import { useSearchParams } from "react-router-dom";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "company", label: "Company A–Z" },
  { value: "followUp", label: "Follow-up date" },
];

function matchesSearch(app, query) {
  const haystack = [app.company, app.role, app.link, ...(app.tags || []).map((t) => t.name)];
  return haystack.filter(Boolean).some((value) => value.toLowerCase().includes(query));
}

function sortApplications(applications, sortBy) {
  const sorted = [...applications];
  switch (sortBy) {
    case "oldest":
      return sorted.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    case "company":
      return sorted.sort((a, b) => a.company.localeCompare(b.company));
    case "followUp":
      return sorted.sort((a, b) => {
        if (!a.followUpDate) return 1;
        if (!b.followUpDate) return -1;
        return new Date(a.followUpDate) - new Date(b.followUpDate);
      });
    default:
      return sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
}

function Dashboard() {
  const { user } = useAuth();
  const { isDemoActive, demoData } = useOnboarding() || {};
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All");
  const [view, setView] = useState("list");
  const [search, setSearch] = useState("");
  const [tagFilter, setTagFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest");
  const [importOpen, setImportOpen] = useState(false);
  const [goalStats, setGoalStats] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const handleSetView = (e) => {
      if (e.detail) setView(e.detail);
    };
    window.addEventListener("jobtrack-set-dashboard-view", handleSetView);
    return () => window.removeEventListener("jobtrack-set-dashboard-view", handleSetView);
  }, []);

  const handleExport = async () => {
    try {
      const res = await api.get("/applications/export", { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = "applications.csv";
      link.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to export applications");
    }
  };

  const handleEdited = (updated) => {
    setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const refresh = async () => {
    try {
      const [appsRes, statsRes] = await Promise.all([
        api.get("/applications"),
        api.get("/applications/stats"),
      ]);
      setApplications(appsRes.data);
      setGoalStats(statsRes.data);
    } catch {
      toast.error("Failed to refresh applications");
    }
  };

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const [appsRes, statsRes] = await Promise.all([
          api.get("/applications"),
          api.get("/applications/stats"),
        ]);
        if (!ignore) {
          setApplications(appsRes.data);
          setGoalStats(statsRes.data);
        }
      } catch {
        if (!ignore) toast.error("Failed to load applications");
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  const handleAdd = async (data) => {
    const res = await api.post("/applications", data);
    setApplications((prev) => [res.data, ...prev]);
    setGoalStats((prev) => prev && { ...prev, thisWeekCount: prev.thisWeekCount + 1 });
  };

  const handleStatusChange = async (id, status) => {
    const app = applications.find((a) => a.id === id);
    const res = await api.put(`/applications/${id}`, { ...app, status });
    setApplications((prev) => prev.map((a) => (a.id === id ? res.data : a)));
  };

  const handleDelete = async (id) => {
    const app = applications.find((a) => a.id === id);
    await api.delete(`/applications/${id}`);
    setApplications((prev) => prev.filter((a) => a.id !== id));

    if (app) {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const wasThisWeek = new Date(app.createdAt) >= sevenDaysAgo;
      if (wasThisWeek) {
        setGoalStats((prev) => prev && { ...prev, thisWeekCount: Math.max(0, prev.thisWeekCount - 1) });
      }
    }
  };

  const handleNoteAdded = (appId, note) => {
    setApplications((prev) =>
      prev.map((a) =>
        a.id === appId ? { ...a, activityLogs: [note, ...(a.activityLogs || [])] } : a
      )
    );
  };

  const handleAttachmentAdded = (appId, attachment) => {
    setApplications((prev) =>
      prev.map((a) =>
        a.id === appId ? { ...a, attachments: [...(a.attachments || []), attachment] } : a
      )
    );
  };

  const handleAttachmentDeleted = (appId, attachmentId) => {
    setApplications((prev) =>
      prev.map((a) =>
        a.id === appId
          ? { ...a, attachments: a.attachments.filter((f) => f.id !== attachmentId) }
          : a
      )
    );
  };

  const handleSelectApplication = (appId) => {
    setView("list");
    setFilter("All");
    setSearch("");
    setTagFilter("All");
    setTimeout(() => {
      const el = document.getElementById(`app-${appId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-accent");
        setTimeout(() => el.classList.remove("ring-2", "ring-accent"), 1500);
      }
    }, 250);
  };

  useEffect(() => {
    const highlightId = searchParams.get("highlight");
    if (highlightId && applications.length > 0) {
      handleSelectApplication(Number(highlightId));
      setSearchParams({});
    }
  }, [applications, searchParams]);

  const activeApps = (isDemoActive && applications.length === 0) ? demoData.applications : applications;
  const activeGoalStats = (isDemoActive && (!goalStats || applications.length === 0)) ? demoData.goalStats : goalStats;

  const allTags = useMemo(
    () => [...new Set(activeApps.flatMap((a) => (a.tags || []).map((t) => t.name)))].sort(),
    [activeApps]
  );

  const hasActiveFilters = filter !== "All" || tagFilter !== "All" || search.trim() !== "";

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = activeApps.filter((app) => {
      if (filter !== "All" && app.status !== filter) return false;
      if (tagFilter !== "All" && !(app.tags || []).some((t) => t.name === tagFilter)) return false;
      if (query && !matchesSearch(app, query)) return false;
      return true;
    });
    return sortApplications(matches, sortBy);
  }, [activeApps, filter, tagFilter, search, sortBy]);

  const clearFilters = () => {
    setFilter("All");
    setTagFilter("All");
    setSearch("");
  };

  const statuses = ["All", ...APPLICATION_STATUSES];

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Welcome back{user?.name ? `, ${user.name}` : ""}</h1>
        <p className="text-sm text-muted dark:text-muted-dark">
          {activeApps.length} application{activeApps.length !== 1 ? "s" : ""} tracked
        </p>
      </div>

      {activeGoalStats && (
        <div className="mb-4">
          <WeeklyGoalBar current={activeGoalStats.thisWeekCount} goal={activeGoalStats.weeklyGoal} />
        </div>
      )}

      <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
        <div className="flex gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-1 -mx-1 px-1">
          {statuses.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${filter === s
                ? "bg-accent text-white"
                : "bg-elevated dark:bg-elevated-dark text-muted dark:text-muted-dark hover:text-ink dark:hover:text-ink-dark"
                }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex bg-elevated dark:bg-elevated-dark rounded-lg p-1">
            <button
              onClick={() => setView("list")}
              data-tour="view-list"
              title="List view"
              className={`p-1.5 rounded ${view === "list" ? "bg-surface dark:bg-surface-dark shadow-sm text-accent" : "text-muted dark:text-muted-dark"}`}
            >
              <List size={16} />
            </button>
            <button
              onClick={() => setView("kanban")}
              data-tour="view-kanban"
              title="Kanban view"
              className={`p-1.5 rounded ${view === "kanban" ? "bg-surface dark:bg-surface-dark shadow-sm text-accent" : "text-muted dark:text-muted-dark"}`}
            >
              <LayoutGrid size={16} />
            </button>
            <button
              onClick={() => setView("analytics")}
              data-tour="view-analytics"
              title="Analytics view"
              className={`p-1.5 rounded ${view === "analytics" ? "bg-surface dark:bg-surface-dark shadow-sm text-accent" : "text-muted dark:text-muted-dark"}`}
            >
              <BarChart3 size={16} />
            </button>
          </div>

          <button
            onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-elevated dark:bg-elevated-dark text-muted dark:text-muted-dark text-sm hover:text-ink dark:hover:text-ink-dark"
          >
            <Search size={14} /> Search
            <kbd className="text-xs bg-surface dark:bg-surface-dark px-1.5 py-0.5 rounded border border-border-subtle dark:border-border-subtle-dark">
              ⌘K
            </kbd>
          </button>

          <button
            onClick={() => setImportOpen(true)}
            className="p-2 rounded-lg bg-elevated dark:bg-elevated-dark text-muted dark:text-muted-dark hover:text-ink dark:hover:text-ink-dark"
            title="Import from CSV"
          >
            <Upload size={16} />
          </button>

          <button
            onClick={handleExport}
            className="p-2 rounded-lg bg-elevated dark:bg-elevated-dark text-muted dark:text-muted-dark hover:text-ink dark:hover:text-ink-dark"
            title="Export as CSV"
          >
            <Download size={16} />
          </button>

          <div data-tour="add-application">
            <AddApplicationForm onAdd={handleAdd} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="relative flex-1 min-w-45">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted dark:text-muted-dark" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by company, role, or tag..."
            aria-label="Filter applications"
            className="w-full pl-8 pr-8 py-2 text-sm rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark focus:outline-none focus:ring-2 focus:ring-accent"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted dark:text-muted-dark hover:text-ink dark:hover:text-ink-dark"
              title="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          aria-label="Filter by tag"
          className="py-2 pl-2.5 pr-7 text-sm rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark focus:outline-none focus:ring-2 focus:ring-accent"
        >
          <option value="All">All tags</option>
          {allTags.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort applications"
          className="py-2 pl-2.5 pr-7 text-sm rounded-lg bg-elevated dark:bg-elevated-dark border border-border-subtle dark:border-border-subtle-dark focus:outline-none focus:ring-2 focus:ring-accent"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <div className="flex items-center gap-2 text-xs text-muted dark:text-muted-dark">
            <span>
              {filtered.length} of {activeApps.length} shown
            </span>
            <button onClick={clearFilters} className="text-accent hover:underline">
              Clear filters
            </button>
          </div>
        )}
      </div>

      {view === "analytics" ? (
        <AnalyticsView />
      ) : loading ? (
        <p className="text-muted dark:text-muted-dark">Loading...</p>
      ) : filtered.length === 0 ? (
        <div className="text-center py-10">
          <p className="text-muted dark:text-muted-dark">
            {activeApps.length === 0
              ? "No applications yet — add your first one or import a CSV."
              : "No applications match your filters."}
          </p>
          {activeApps.length > 0 && (
            <button onClick={clearFilters} className="text-sm text-accent hover:underline mt-2">
              Clear filters
            </button>
          )}
        </div>
      ) : view === "kanban" ? (
        <KanbanBoard
          applications={filtered}
          onStatusChange={handleStatusChange}
          onDelete={handleDelete}
        />
      ) : (
        <div className="space-y-3" data-tour="app-card">
          {filtered.map((app) => (
            <ApplicationCard
              key={app.id}
              app={app}
              onStatusChange={handleStatusChange}
              onDelete={handleDelete}
              onNoteAdded={handleNoteAdded}
              onAttachmentAdded={handleAttachmentAdded}
              onAttachmentDeleted={handleAttachmentDeleted}
              onEdited={handleEdited}
            />
          ))}
        </div>
      )}

      <CommandPalette applications={activeApps} onSelectApplication={handleSelectApplication} />

      <ImportApplicationsModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={refresh}
      />
    </AppShell>
  );
}

export default Dashboard;
