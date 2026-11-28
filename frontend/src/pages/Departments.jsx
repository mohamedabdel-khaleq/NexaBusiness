import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";

import API from "../services/api";
import { useAuth } from "../context/AuthContext";

const EMPTY_FORM = {
  name: "",
  description: "",
};

function getErrorMessage(error, fallback) {
  if (error.response?.status === 403) {
    return "You do not have permission to perform this action.";
  }

  return error.response?.data?.message || error.message || fallback;
}

function Departments() {
  const { user } = useAuth();
  const permissions = user?.permissions || [];
  const canCreate = permissions.includes("employees.create");
  const canUpdate = permissions.includes("employees.update");
  const canDelete = permissions.includes("employees.delete");

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const fetchDepartments = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await API.get("/departments");
      if (!Array.isArray(response.data?.departments)) {
        throw new Error("The departments response was invalid.");
      }

      setDepartments(response.data.departments);
    } catch (fetchError) {
      console.error("Fetch departments error:", fetchError);
      setError(getErrorMessage(fetchError, "Failed to load departments."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = window.setTimeout(fetchDepartments, 0);
    return () => window.clearTimeout(timeoutId);
  }, [fetchDepartments]);

  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return departments;

    return departments.filter((department) =>
      [department.name, department.description, department.id]
        .some((value) => String(value || "").toLowerCase().includes(query))
    );
  }, [departments, search]);

  const openForm = (department = null) => {
    setEditingDepartment(department);
    setForm({
      name: department?.name || "",
      description: department?.description || "",
    });
    setError("");
    setSuccess("");
    setModalOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingDepartment(null);
    setForm(EMPTY_FORM);
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    const description = form.description.trim();

    if (!name) {
      setError("Department name is required.");
      return;
    }
    if (name.length > 100) {
      setError("Department name must be 100 characters or fewer.");
      return;
    }
    if (description.length > 500) {
      setError("Description must be 500 characters or fewer.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = { name, description };
      if (editingDepartment) {
        await API.put(`/departments/${editingDepartment.id}`, payload);
      } else {
        await API.post("/departments", payload);
      }

      setModalOpen(false);
      setEditingDepartment(null);
      setForm(EMPTY_FORM);
      setSuccess(
        editingDepartment
          ? "Department updated successfully."
          : "Department created successfully."
      );
      await fetchDepartments();
    } catch (saveError) {
      console.error("Save department error:", saveError);
      setError(getErrorMessage(saveError, "Failed to save department."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (department) => {
    if (department.employees?.length > 0) return;
    if (!window.confirm(`Delete the "${department.name}" department?`)) return;

    try {
      setDeletingId(department.id);
      setError("");
      setSuccess("");
      await API.delete(`/departments/${department.id}`);
      setSuccess("Department deleted successfully.");
      await fetchDepartments();
    } catch (deleteError) {
      console.error("Delete department error:", deleteError);
      setError(getErrorMessage(deleteError, "Failed to delete department."));
    } finally {
      setDeletingId(null);
    }
  };

  const employeeCount = departments.reduce(
    (total, department) => total + (department.employees?.length || 0),
    0
  );

  return (
    <div className="min-h-full space-y-7 bg-white p-1 text-slate-900">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-700">
            <Building2 size={16} />
            Employee Management
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Departments
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Create and manage departments used by employee records.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            <Plus size={18} />
            Add Department
          </button>
        )}
      </header>

      {success && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          {success}
        </div>
      )}

      {error && !modalOpen && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <p className="flex-1">{error}</p>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
            <X size={17} />
          </button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <SummaryCard label="Departments" value={departments.length} icon={Building2} />
        <SummaryCard label="Employees assigned" value={employeeCount} icon={Users} />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">All Departments</h2>
            <p className="mt-1 text-sm text-slate-500">
              Departments are required when adding an employee.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search departments..."
                aria-label="Search departments"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-50 sm:w-64"
              />
            </div>
            <button
              type="button"
              onClick={fetchDepartments}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 p-8">
            <LoaderCircle size={30} className="animate-spin text-blue-600" />
            <p className="text-sm text-slate-500">Loading departments...</p>
          </div>
        ) : filteredDepartments.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              {search ? <Search size={27} /> : <Building2 size={29} />}
            </div>
            <h3 className="text-lg font-semibold text-slate-900">
              {search ? "No matching departments" : "No departments yet"}
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
              {search
                ? "Try another search term."
                : "Create a department before adding employees."}
            </p>
            {!search && canCreate && (
              <button
                type="button"
                onClick={() => openForm()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                <Plus size={17} />
                Create Department
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredDepartments.map((department) => {
              const assignedEmployees = department.employees?.length || 0;
              return (
                <article
                  key={department.id}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <Building2 size={21} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="break-words font-semibold text-slate-900">
                        {department.name}
                      </h3>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-500">
                        {department.description || "No description provided."}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <Users size={14} />
                        {assignedEmployees} {assignedEmployees === 1 ? "employee" : "employees"}
                      </p>
                    </div>
                  </div>
                  {(canUpdate || canDelete) && (
                    <div className="flex shrink-0 items-center gap-2">
                      {canUpdate && (
                        <button
                          type="button"
                          onClick={() => openForm(department)}
                          aria-label={`Edit ${department.name}`}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Pencil size={17} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(department)}
                          disabled={deletingId === department.id || assignedEmployees > 0}
                          title={
                            assignedEmployees > 0
                              ? "A department with employees cannot be deleted."
                              : "Delete department"
                          }
                          aria-label={`Delete ${department.name}`}
                          className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {deletingId === department.id ? (
                            <LoaderCircle size={17} className="animate-spin" />
                          ) : (
                            <Trash2 size={17} />
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {!loading && filteredDepartments.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-500">
            Showing {filteredDepartments.length} of {departments.length} departments
          </div>
        )}
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="department-modal-title"
            className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
              <div>
                <h2 id="department-modal-title" className="text-xl font-bold text-slate-900">
                  {editingDepartment ? "Edit Department" : "Add Department"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingDepartment
                    ? "Update this department's details."
                    : "Enter a name and optional description."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close dialog"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}
              <div>
                <label htmlFor="department-name" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Department name <span className="text-red-500">*</span>
                </label>
                <input
                  id="department-name"
                  name="name"
                  value={form.name}
                  onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
                  maxLength={100}
                  required
                  autoFocus
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label htmlFor="department-description" className="mb-1.5 block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  id="department-description"
                  name="description"
                  value={form.description}
                  onChange={(event) => setForm((previous) => ({ ...previous, description: event.target.value }))}
                  maxLength={500}
                  rows={4}
                  className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving && <LoaderCircle size={16} className="animate-spin" />}
                  {editingDepartment ? "Save Changes" : "Create Department"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, icon: Icon }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
        </div>
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Icon size={23} />
        </div>
      </div>
    </div>
  );
}

export default Departments;
