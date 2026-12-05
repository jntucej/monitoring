// @ts-nocheck
"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { 
  FileText, 
  Plus, 
  Search, 
  CheckCircle2, 
  Clock, 
  Send,
  Sparkles,
  Tag,
  ArrowLeft
} from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import Link from "next/link";

interface ContentItem {
  id: string;
  title: string;
  category: string;
  author_name: string;
  created_at: string;
  status: string;
  priority: string;
  content: string;
}

export default function HodContentsPage() {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("Academics");
  const [newPriority, setNewPriority] = useState("Normal");
  const [newContent, setNewContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const { data, mutate, loading } = useApiResource<{
    contents: ContentItem[];
    categories: string[];
    summary: { total: number; active: number; pendingReview: number };
  }>(`/api/hod/contents?category=${selectedCategory}&search=${encodeURIComponent(searchQuery)}`);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/hod/contents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          category: newCategory,
          priority: newPriority,
          content: newContent,
          author_name: "Department HOD"
        })
      });

      if (res.ok) {
        setSuccessMessage("Department content published successfully.");
        setNewTitle("");
        setNewContent("");
        setShowCreateModal(false);
        mutate();
        setTimeout(() => setSuccessMessage(""), 4000);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const categories = data?.categories || ["all", "Academics", "Exams", "Faculty", "Notices", "Laboratories"];
  const contents = data?.contents || [];
  const summary = data?.summary || { total: 0, active: 0, pendingReview: 0 };

  return (
    <div className="min-h-screen bg-neutral-50/50 p-4 sm:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Navigation & Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link 
              href="/hod/dashboard" 
              className="w-9 h-9 rounded-xl bg-white border border-neutral-200 flex items-center justify-center text-neutral-600 hover:bg-neutral-100 transition-all shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-neutral-900 tracking-tight">Department Contents</h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-700 border border-neutral-200">
                  HOD Module
                </span>
              </div>
              <p className="text-xs text-neutral-500">Manage departmental announcements, lab schedules, and notices</p>
            </div>
          </div>
        </div>

        {/* Top Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Total Publications</p>
              <h3 className="text-2xl font-bold text-neutral-900 mt-1">{summary.total}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-800">
              <FileText className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-emerald-600 uppercase tracking-wider">Active Notices</p>
              <h3 className="text-2xl font-bold text-emerald-900 mt-1">{summary.active}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-amber-600 uppercase tracking-wider">Pending Review</p>
              <h3 className="text-2xl font-bold text-amber-900 mt-1">{summary.pendingReview}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <Clock className="w-6 h-6" />
            </div>
          </div>
        </div>

        {successMessage && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {successMessage}
          </div>
        )}

        {/* Filters & Action Bar */}
        <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-2 sm:pb-0">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-all whitespace-nowrap ${
                  selectedCategory === cat
                    ? "bg-neutral-900 text-white shadow-sm"
                    : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                placeholder="Search notices..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/10"
              />
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-medium rounded-xl flex items-center gap-2 transition-all shadow-sm shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Notice
            </button>
          </div>
        </div>

        {/* Content Feed */}
        <div className="grid grid-cols-1 gap-4">
          {loading ? (
            <div className="bg-white p-12 rounded-2xl border border-neutral-200 text-center text-neutral-500 text-sm">
              Loading department publications...
            </div>
          ) : contents.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-neutral-200 text-center text-neutral-500 text-sm">
              No department contents found matching your filter.
            </div>
          ) : (
            contents.map((item) => (
              <div 
                key={item.id}
                className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm hover:border-neutral-300 transition-all flex flex-col md:flex-row md:items-center justify-between gap-6"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 text-neutral-800 border border-neutral-200 flex items-center gap-1">
                      <Tag className="w-3 h-3 text-neutral-500" />
                      {item.category}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium ${
                      item.priority === "Urgent" || item.priority === "High"
                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                        : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    }`}>
                      {item.priority} Priority
                    </span>
                    <span className="text-xs text-neutral-400 font-mono">• {formatDateTime(item.created_at)}</span>
                  </div>

                  <h3 className="text-base font-bold text-neutral-900 tracking-tight">
                    {item.title}
                  </h3>

                  <p className="text-xs text-neutral-600 line-clamp-2 leading-relaxed">
                    {item.content}
                  </p>

                  <div className="flex items-center gap-2 pt-1 text-[11px] text-neutral-500 font-medium">
                    <span>Author: {item.author_name}</span>
                    <span>•</span>
                    <span className="text-emerald-700 font-semibold">{item.status}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start md:self-center shrink-0">
                  <button 
                    onClick={() => alert(`Viewing department notice:\n\n${item.title}\n\n${item.content}`)}
                    className="px-3.5 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-medium transition-all"
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Create Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-neutral-200 space-y-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-neutral-900 text-white flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-neutral-900 text-base">New Department Notice</h3>
                </div>
                <button 
                  onClick={() => setShowCreateModal(false)}
                  className="text-neutral-400 hover:text-neutral-600 text-sm font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Title / Subject</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lab Equipment Maintenance & Roster Update"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/10"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">Category</label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/10"
                    >
                      <option value="Academics">Academics</option>
                      <option value="Exams">Exams</option>
                      <option value="Faculty">Faculty</option>
                      <option value="Notices">Notices</option>
                      <option value="Laboratories">Laboratories</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">Priority</label>
                    <select
                      value={newPriority}
                      onChange={(e) => setNewPriority(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/10"
                    >
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Notice Body / Content</label>
                  <textarea
                    required
                    rows={5}
                    placeholder="Enter departmental announcement or notice text here..."
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-100">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-medium transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-medium transition-all shadow-sm flex items-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submitting ? "Publishing..." : "Publish Notice"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</div>
  );
}
