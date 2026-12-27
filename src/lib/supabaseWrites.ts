// Fire-and-forget Supabase write helpers that mirror local store mutations.
// All helpers are best-effort: failures are logged but never throw to callers,
// so the optimistic UI never blocks on the network.
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Lead, Quotation } from "./mock-data";
import type { Activity, AttendanceRecord, Profile, Project } from "./store";

// Profile map (name → id) populated by useSupabaseSync.
let profileByName = new Map<string, string>();
let currentProfileId: string | null = null;
let currentUserId: string | null = null;

export function setProfileMap(
  map: Map<string, string>,
  profileId: string | null,
  userId: string | null,
) {
  profileByName = map;
  currentProfileId = profileId;
  currentUserId = userId;
}

const ownerId = (name?: string) => (name ? (profileByName.get(name) ?? null) : null);
const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function warn(label: string, error: unknown) {
  console.warn(`[supabase] ${label} failed`, error);
  const msg = (error as any)?.message ?? String(error);
  toast.error(`${label}: ${msg}`);
}

// ---------------- Settings / Config ----------------
export async function sbAddActivityType(t: string) {
  if (!currentUserId) return;
  const key = t.toLowerCase().replace(/\s+/g, "_");
  const { error } = await supabase.from("activity_types_config").insert({
    key,
    label_en: t,
  });
  if (error) warn("add activity type", error);
}

export async function sbRemoveActivityType(t: string) {
  if (!currentUserId) return;
  const { error } = await supabase.from("activity_types_config").delete().eq("label_en", t);
  if (error) warn("remove activity type", error);
}

const stageColorTimers = new Map<string, ReturnType<typeof setTimeout>>();

export async function sbRenameStage(key: string, label: string, lang?: string) {
  if (!currentUserId) return;
  const patch = lang === "ar" ? { label_ar: label } : { label_en: label };
  const { error } = await supabase.from("pipeline_stages").update(patch).eq("key", key);
  if (error) warn("rename stage", error);
}

export function sbSetStageColor(key: string, color: string) {
  if (!currentUserId) return;
  const prev = stageColorTimers.get(key);
  if (prev) clearTimeout(prev);
  stageColorTimers.set(
    key,
    setTimeout(async () => {
      stageColorTimers.delete(key);
      const { error } = await supabase.from("pipeline_stages").update({ color }).eq("key", key);
      if (error) warn("update stage color", error);
    }, 250),
  );
}

export async function sbReorderStages(stages: { key: string }[]) {
  if (!currentUserId) return;
  await Promise.all(
    stages.map((st, idx) =>
      supabase
        .from("pipeline_stages")
        .update({ sort_order: idx + 1 })
        .eq("key", st.key)
        .then(({ error }) => {
          if (error) warn(`reorder stage ${st.key}`, error);
        }),
    ),
  );
}

export async function sbAddStage(stage: {
  key: string;
  label: string;
  color: string;
  sortOrder: number;
  lang?: string;
}) {
  if (!currentUserId) return;
  const { error } = await supabase.from("pipeline_stages").insert({
    key: stage.key,
    label_en: stage.label,
    label_ar: stage.lang === "ar" ? stage.label : null,
    color: stage.color,
    sort_order: stage.sortOrder,
  });
  if (error) warn("add stage", error);
}

export async function sbRemoveStage(key: string) {
  if (!currentUserId) return;
  const { error } = await supabase.from("pipeline_stages").delete().eq("key", key);
  if (error) warn("remove stage", error);
}

// ---------------- Leads ----------------
export async function sbAddLead(id: string, l: Omit<Lead, "id" | "updatedAt">) {
  if (!currentUserId) return;
  const { error } = await supabase.from("leads").insert({
    tag: l.tag ?? null,
    id,
    code: (l as any).code ?? null,
    company_en: l.company,
    contact_name_en: l.contact,
    email: l.email ?? null,
    phone: l.phone ?? null,
    source_en: l.source,
    industry_en: l.industry,
    status: l.status as any,
    value: l.value,
    owner_id: ownerId(l.owner),
    city_en: l.city || null,
    country: l.country || "Egypt",
    street_en: l.street ?? null,
    lat: l.lat ?? null,
    lng: l.lng ?? null,
    probability: l.probability ?? 0,
    expected_close_date: l.expectedCloseDate ?? null,
    project_id: (l as any).projectId ?? null,
    consultant_id: (l as any).consultantId ?? null,
    deadline_date: (l as any).deadlineDate ?? null,
    received_documents: (l as any).receivedDocuments ?? [],
    received_documents_other: (l as any).receivedDocumentsOther ?? null,

    created_by: currentUserId,
  } as any);
  if (error) warn("Save lead", error);
}

export async function sbUpdateLead(id: string, patch: Partial<Lead>) {
  if (!isUuid(id)) return;
  const row: Record<string, any> = {};
  if ((patch as any).code !== undefined) row.code = (patch as any).code ?? null;
  if (patch.company !== undefined) row.company_en = patch.company;
  if (patch.contact !== undefined) row.contact_name_en = patch.contact;
  if (patch.email !== undefined) row.email = patch.email;
  if (patch.phone !== undefined) row.phone = patch.phone;
  if (patch.source !== undefined) row.source_en = patch.source;
  if (patch.industry !== undefined) row.industry_en = patch.industry;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.value !== undefined) row.value = patch.value;
  if (patch.owner !== undefined) row.owner_id = ownerId(patch.owner);
  if (patch.city !== undefined) row.city_en = patch.city;
  if ((patch as any).country !== undefined) row.country = (patch as any).country;
  if (patch.street !== undefined) row.street_en = patch.street;
  if (patch.lat !== undefined) row.lat = patch.lat;
  if (patch.lng !== undefined) row.lng = patch.lng;
  if (patch.probability !== undefined) row.probability = patch.probability;
  if (patch.expectedCloseDate !== undefined) row.expected_close_date = patch.expectedCloseDate;
  if (patch.projectId !== undefined) row.project_id = patch.projectId ?? null;
  if ((patch as any).consultantId !== undefined) row.consultant_id = (patch as any).consultantId ?? null;
  if ((patch as any).deadlineDate !== undefined) row.deadline_date = (patch as any).deadlineDate ?? null;
  if (patch.tag !== undefined) row.tag = patch.tag ?? null;
  if (patch.pendingWonApproval !== undefined) row.pending_won_approval = patch.pendingWonApproval;
  if (patch.receivedDocuments !== undefined) row.received_documents = patch.receivedDocuments;
  if (patch.receivedDocumentsOther !== undefined) row.received_documents_other = patch.receivedDocumentsOther ?? null;
  if (Object.keys(row).length === 0) return;
  const { error } = await supabase
    .from("leads")
    .update(row as any)
    .eq("id", id);
  if (error) warn("Update lead", error);
}

export async function sbDeleteLead(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase.from("leads").delete().eq("id", id);
  if (error) warn("Delete lead", error);
}

export async function sbSetLeadDistrict(id: string, district: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase.from("leads").update({ district_en: district }).eq("id", id);
  if (error) warn("Update lead district", error);
}

// ---------------- Activities ----------------
export async function sbAddActivity(id: string, a: Activity) {
  if (!currentUserId) return;
  const { error } = await supabase.from("activities").insert({
    id,
    type: a.type as any,
    title_en: a.title,
    lead_id: a.leadId && isUuid(a.leadId) ? a.leadId : null,
    project_id: a.projectId && isUuid(a.projectId) ? a.projectId : null,
    due_date: a.dueDate,
    time: a.time && a.time !== "—" ? a.time : null,
    owner_id: ownerId(a.owner) ?? currentProfileId,
    status: a.status as any,
    notes_en: a.notes ?? null,
    est_minutes: a.estMinutes ?? 60,
    presales_team: (a.presalesTeam ?? []).map((n) => ownerId(n)).filter(Boolean) as string[],
    created_by: currentUserId,
    approval_status: a.approvalStatus ?? "approved",
  });
  if (error) warn("Save activity", error);
}

export async function sbUpdateActivity(id: string, patch: Partial<Activity>) {
  if (!isUuid(id)) return;
  const row: Record<string, any> = {};
  if (patch.type !== undefined) row.type = patch.type;
  if (patch.title !== undefined) row.title_en = patch.title;
  if (patch.leadId !== undefined)
    row.lead_id = patch.leadId && isUuid(patch.leadId) ? patch.leadId : null;
  if (patch.projectId !== undefined)
    row.project_id = patch.projectId && isUuid(patch.projectId) ? patch.projectId : null;
  if (patch.dueDate !== undefined) row.due_date = patch.dueDate;
  if (patch.time !== undefined) row.time = patch.time && patch.time !== "—" ? patch.time : null;
  if (patch.owner !== undefined) row.owner_id = ownerId(patch.owner);
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.notes !== undefined) row.notes_en = patch.notes;
  if (patch.estMinutes !== undefined) row.est_minutes = patch.estMinutes;
  if (patch.presalesTeam !== undefined)
    row.presales_team = patch.presalesTeam.map((n) => ownerId(n)).filter(Boolean);
  if (Object.keys(row).length === 0) return;
  const { error } = await supabase
    .from("activities")
    .update(row as any)
    .eq("id", id);
  if (error) warn("Update activity", error);
}

export async function sbDeleteActivity(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase.from("activities").delete().eq("id", id);
  if (error) warn("Delete activity", error);
}

export async function sbApproveActivity(id: string, reviewNote?: string) {
  if (!isUuid(id) || !currentUserId) return;
  const patch: Record<string, any> = {
    approval_status: "approved",
    approved_by: currentUserId,
    approved_at: new Date().toISOString(),
    rejection_reason: null,
  };
  if (reviewNote !== undefined) patch.review_note = reviewNote || null;
  const { error } = await supabase
    .from("activities")
    .update(patch as any)
    .eq("id", id);
  if (error) warn("Approve activity", error);
}

export async function sbRejectActivity(id: string, reason: string) {
  if (!isUuid(id) || !currentUserId) return;
  const { error } = await supabase
    .from("activities")
    .update({
      approval_status: "rejected",
      approved_by: currentUserId,
      approved_at: new Date().toISOString(),
      rejection_reason: reason,
    } as any)
    .eq("id", id);
  if (error) warn("Reject activity", error);
}

export async function sbSetActivityReviewNote(id: string, note: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase
    .from("activities")
    .update({ review_note: note || null } as any)
    .eq("id", id);
  if (error) warn("Save review note", error);
}

// ---------------- Projects ----------------
export async function sbAddProject(id: string, p: Project) {
  const { error } = await supabase.from("projects").insert({
    id,
    name_en: p.name,
    progress: p.progress,
    budget: p.budget,
    offered_value: p.offeredValue,
    status: p.status as any,
    category_en: p.category ?? null,
    competitors: p.competitors ?? [],
    project_type_en: (p as any).projectType ?? null,
    city_en: (p as any).city ?? null,
    district_en: (p as any).district ?? null,
    street_en: (p as any).street ?? null,
    start_date: (p as any).startDate || null,
    end_date: (p as any).endDate || null,
    description_en: p.description || null,
    contact_name: p.contactName || null,
    contact_title: (p as any).contactTitle || null,
    account_type: (p as any).accountType || null,
    other_account_type: (p as any).otherAccountType || null,
    website: p.website || null,
    extra_contacts: (p as any).extraContacts?.length ? (p as any).extraContacts : null,
    client_name: p.client || null,
    client_email: p.clientEmail || null,
    client_phone: p.clientPhone || null,
  } as any);
  if (error) warn("Save project", error);
  else {
    const insertsFromNames: { project_id: string; profile_id: string }[] = [];
    if (p.teamMembers && p.teamMembers.length > 0) {
      p.teamMembers
        .map((name) => profileByName.get(name))
        .filter(Boolean)
        .forEach((pid) => insertsFromNames.push({ project_id: id, profile_id: pid as string }));
    }
    // Also insert explicitly provided profile IDs (e.g. from admin importing for a specific employee)
    const extraIds = ((p as any).memberProfileIds as string[] | undefined) ?? [];
    extraIds.filter(isUuid).forEach((pid) => {
      if (!insertsFromNames.some((r) => r.profile_id === pid)) {
        insertsFromNames.push({ project_id: id, profile_id: pid });
      }
    });
    if (insertsFromNames.length > 0) {
      await supabase.from("project_members").insert(insertsFromNames);
    }
  }
}

export async function sbUpdateProject(id: string, patch: Partial<Project>) {
  if (!isUuid(id)) return;
  const row: Record<string, any> = {};
  if (patch.name !== undefined) row.name_en = patch.name;
  if (patch.progress !== undefined) row.progress = patch.progress;
  if (patch.budget !== undefined) row.budget = patch.budget;
  if (patch.offeredValue !== undefined) row.offered_value = patch.offeredValue;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.category !== undefined) row.category_en = patch.category;
  if (patch.competitors !== undefined) row.competitors = patch.competitors;
  if ((patch as any).startDate !== undefined) row.start_date = (patch as any).startDate || null;
  if ((patch as any).endDate !== undefined) row.end_date = (patch as any).endDate || null;
  if (patch.accountType !== undefined) row.account_type = patch.accountType;
  if (patch.otherAccountType !== undefined) row.other_account_type = patch.otherAccountType;
  if (patch.website !== undefined) row.website = patch.website;
  if (patch.description !== undefined) row.description_en = patch.description;
  if (patch.contactName !== undefined) row.contact_name = patch.contactName;
  if ((patch as any).contactTitle !== undefined) row.contact_title = (patch as any).contactTitle;
  if (patch.extraContacts !== undefined)
    row.extra_contacts = patch.extraContacts?.length ? patch.extraContacts : null;
  if (patch.client !== undefined) row.client_name = patch.client;
  if (patch.clientEmail !== undefined) row.client_email = patch.clientEmail;
  if (patch.clientPhone !== undefined) row.client_phone = patch.clientPhone;
  if (Object.keys(row).length > 0) {
    const { error } = await supabase
      .from("projects")
      .update(row as any)
      .eq("id", id);
    if (error) warn("Update project", error);
  }
  if (patch.teamMembers !== undefined) {
    await supabase.from("project_members").delete().eq("project_id", id);
    const inserts = patch.teamMembers
      .map((name) => profileByName.get(name))
      .filter(Boolean)
      .map((pid) => ({ project_id: id, profile_id: pid as string }));
    if (inserts.length > 0) {
      await supabase.from("project_members").insert(inserts);
    }
  }
}

export async function sbDeleteProject(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) warn("Delete project", error);
}

export async function sbValidateLeadWon(
  leadId: string,
  hasCatalogItems: boolean,
): Promise<string[]> {
  const errors: string[] = [];
  if (!hasCatalogItems) {
    errors.push("Systems (Catalog Items) are missing.");
  }
  const attachments = await sbListLeadAttachments(leadId);
  if (attachments.length === 0) {
    errors.push("Attachments are missing.");
  }
  const notes = await sbListLeadNotes(leadId);
  if (notes.length === 0) {
    errors.push("Notes are missing.");
  }
  return errors;
}

// ---------------- Notes (lead_notes) ----------------
export function getCurrentProfileId() {
  return currentProfileId;
}
export function getCurrentUserId() {
  return currentUserId;
}

export async function sbAddNote(id: string, leadId: string, text: string) {
  if (!isUuid(leadId) || !currentProfileId) {
    const msg = "Sign in required to save notes";
    toast.error(msg);
    throw new Error(msg);
  }
  const { error } = await supabase.from("lead_notes").insert({
    id,
    lead_id: leadId,
    text_en: text,
    author_id: currentProfileId,
  });
  if (error) {
    warn("Save note", error);
    throw error;
  }
}

export async function sbDeleteNote(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase.from("lead_notes").delete().eq("id", id);
  if (error) warn("Delete note", error);
}

export async function sbListLeadNotes(leadId: string) {
  if (!isUuid(leadId)) return [];
  const { data, error } = await supabase
    .from("lead_notes")
    .select("id, text_en, text_ar, author_id, created_at")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false });
  if (error) {
    warn("Load notes", error);
    return [];
  }
  return data ?? [];
}

// ---------------- Lead attachments (storage + attachments table) ----------------
const LEAD_BUCKET = "lead-attachments";

export async function sbListLeadAttachments(leadId: string) {
  if (!isUuid(leadId)) return [];
  const { data, error } = await supabase
    .from("attachments")
    .select("id, name_en, storage_path, mime, size_bytes, uploaded_by, created_at")
    .eq("parent_table", "lead")
    .eq("parent_id", leadId)
    .order("created_at", { ascending: false });
  if (error) {
    warn("Load attachments", error);
    return [];
  }
  return data ?? [];
}

export const LEAD_ATTACHMENT_MAX_BYTES = 3 * 1024 * 1024; // 3 MB
export const LEAD_ATTACHMENT_ALLOWED_MIME = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
] as const;
export const LEAD_ATTACHMENT_ALLOWED_EXT = ["pdf", "png", "jpg", "jpeg"] as const;

export function validateLeadAttachment(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeOk = !file.type || (LEAD_ATTACHMENT_ALLOWED_MIME as readonly string[]).includes(file.type);
  const extOk = (LEAD_ATTACHMENT_ALLOWED_EXT as readonly string[]).includes(ext);
  if (!mimeOk || !extOk) return "Only PDF, PNG, JPG, or JPEG files are allowed";
  if (file.size > LEAD_ATTACHMENT_MAX_BYTES) return "File is larger than 3 MB";
  if (file.size === 0) return "File is empty";
  return null;
}

export async function sbUploadLeadAttachment(leadId: string, file: File) {
  if (!isUuid(leadId) || !currentUserId) {
    const msg = "Sign in required to upload attachments";
    toast.error(msg);
    throw new Error(msg);
  }
  const invalid = validateLeadAttachment(file);
  if (invalid) {
    toast.error(invalid);
    throw new Error(invalid);
  }
  const safeName = file.name.replace(/[^\w.\-]+/g, "_");
  const path = `${currentUserId}/${leadId}/${Date.now()}-${safeName}`;
  const up = await supabase.storage.from(LEAD_BUCKET).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  if (up.error) {
    warn("Upload file", up.error);
    throw up.error;
  }
  const { data, error } = await supabase
    .from("attachments")
    .insert({
      parent_table: "lead",
      parent_id: leadId,
      name_en: file.name,
      storage_path: path,
      mime: file.type || null,
      size_bytes: file.size,
      uploaded_by: currentUserId,
    })
    .select("id, name_en, storage_path, mime, size_bytes, uploaded_by, created_at")
    .single();
  if (error) {
    warn("Save attachment", error);
    await supabase.storage.from(LEAD_BUCKET).remove([path]);
    throw error;
  }
  return data;
}

export async function sbDeleteLeadAttachment(attId: string, storagePath: string) {
  const { error } = await supabase.from("attachments").delete().eq("id", attId);
  if (error) {
    warn("Delete attachment", error);
    return false;
  }
  await supabase.storage.from(LEAD_BUCKET).remove([storagePath]);
  return true;
}

export async function sbSignedAttachmentUrl(storagePath: string) {
  const { data, error } = await supabase.storage
    .from(LEAD_BUCKET)
    .createSignedUrl(storagePath, 60 * 10);
  if (error) {
    warn("Sign URL", error);
    return null;
  }
  return data.signedUrl;
}

// ---------------- Avatars (storage) ----------------
export const AVATAR_BUCKET = "avatars";
export const MAX_AVATAR_SIZE = 1 * 1024 * 1024; // 1 MB

export function validateAvatarFile(file: File): string | null {
  const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
  const ext = file.name.split(".").pop()?.toLowerCase();
  const validExt = ["png", "jpg", "jpeg", "webp"].includes(ext || "");
  const mimeOk = !file.type || allowed.includes(file.type);
  if (!mimeOk || !validExt) {
    return "Invalid format. Allowed formats: PNG, JPG, JPEG, WEBP.";
  }
  if (file.size === 0) {
    return "File is empty.";
  }
  if (file.size > MAX_AVATAR_SIZE) {
    return "File size must not exceed 1 MB.";
  }
  return null;
}

export async function sbUploadAvatar(file: File): Promise<string> {
  const invalid = validateAvatarFile(file);
  if (invalid) {
    toast.error(invalid);
    throw new Error(invalid);
  }
  const safeName = file.name.replace(/[^\w.\-]+/g, "_");
  const ext = safeName.split(".").pop() || "jpg";
  const path = `${currentUserId || "public"}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  
  const up = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
    contentType: file.type || `image/${ext}`,
    upsert: true,
  });
  if (up.error) {
    warn("Upload avatar", up.error);
    throw up.error;
  }
  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

// ---------------- Attendance ----------------
export async function sbAddAttendance(id: string, r: AttendanceRecord) {
  if (!currentProfileId) return;
  const { error } = await supabase.from("attendance").insert({
    id,
    profile_id: currentProfileId,
    date: r.date,
    check_in: r.checkIn || null,
    check_out: r.checkOut || null,
    location_en: r.location || null,
    lat: r.lat ?? null,
    lng: r.lng ?? null,
  });
  if (error) warn("Save attendance", error);
}

export async function sbUpdateAttendance(id: string, patch: Partial<AttendanceRecord>) {
  if (!isUuid(id)) return;
  const row: Record<string, any> = {};
  if (patch.date !== undefined) row.date = patch.date;
  if (patch.checkIn !== undefined) row.check_in = patch.checkIn || null;
  if (patch.checkOut !== undefined) row.check_out = patch.checkOut || null;
  if (patch.location !== undefined) row.location_en = patch.location;
  if (patch.lat !== undefined) row.lat = patch.lat;
  if (patch.lng !== undefined) row.lng = patch.lng;
  if (Object.keys(row).length === 0) return;

  const { error } = await supabase
    .from("attendance")
    .update(row as any)
    .eq("id", id);
  if (error) warn("Update attendance", error);
}

// ---------------- Quotations ----------------
export async function sbUpdateQuotation(id: string, patch: Partial<Quotation>) {
  // id from local store may be the `code` not the uuid; resolve via code first.
  const row: Record<string, any> = {};
  if (patch.value !== undefined) row.value = patch.value;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.feedback !== undefined) row.description_en = patch.feedback;
  if (Object.keys(row).length === 0) return;
  const column = isUuid(id) ? "id" : "code";
  const { error } = await supabase
    .from("quotations")
    .update(row as any)
    .eq(column, id);
  if (error) warn("Update quotation", error);
}

export function newUuid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ---------------- Profiles / Users ----------------
import type { AppUser, CatalogCategory, LeadCatalogItem, UserRoleKey, RegisteredAccount } from "./store";

export async function sbAddLeadCatalogItem(payload: Partial<LeadCatalogItem>) {
  const { error } = await supabase.from("lead_catalog_items" as any).insert({
    id: payload.id || newUuid(),
    lead_id: payload.leadId,
    catalog_item_id: payload.catalogItemId,
    quantity: payload.quantity || 1,
  });
  if (error) {
    console.error(error);
    throw new Error(error.message);
  }
}

export async function sbDeleteLeadCatalogItem(id: string) {
  const { error } = await supabase
    .from("lead_catalog_items" as any)
    .delete()
    .eq("id", id);
  if (error) {
    console.error(error);
    throw new Error(error.message);
  }
}

// ---------------- History (audit log) ----------------
export type HistoryModuleDb =
  | "lead"
  | "pipeline"
  | "project"
  | "employee"
  | "activity"
  | "settings"
  | "user";
let cachedGeo: { ip: string | null; city: string | null } | null = null;
let geoPromise: Promise<{ ip: string | null; city: string | null }> | null = null;

async function getClientGeoInfo(): Promise<{ ip: string | null; city: string | null }> {
  if (cachedGeo) return cachedGeo;
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem("int-crm:geo");
      if (raw) {
        cachedGeo = JSON.parse(raw);
        return cachedGeo!;
      }
    } catch {}
  }
  if (!geoPromise) {
    geoPromise = (async () => {
      const providers = [
        {
          url: "https://get.geojs.io/v1/ip/geo.json",
          parse: (d: any) => ({
            ip: typeof d?.ip === "string" ? d.ip : null,
            city: typeof d?.city === "string" ? d.city : null,
          }),
        },
        {
          url: "https://ipwho.is/",
          parse: (d: any) => ({
            ip: typeof d?.ip === "string" ? d.ip : null,
            city: typeof d?.city === "string" ? d.city : null,
          }),
        },
        {
          url: "https://ipapi.co/json/",
          parse: (d: any) => ({
            ip: typeof d?.ip === "string" ? d.ip : null,
            city: typeof d?.city === "string" ? d.city : null,
          }),
        },
        {
          url: "https://api.ipify.org?format=json",
          parse: (d: any) => ({
            ip: typeof d?.ip === "string" ? d.ip : null,
            city: null,
          }),
        },
      ];
      for (const p of providers) {
        try {
          const res = await fetch(p.url, { signal: AbortSignal.timeout(2500) });
          if (!res.ok) continue;
          const data = await res.json();
          const geo = p.parse(data);
          if (geo.ip) {
            cachedGeo = geo;
            try {
              window.sessionStorage.setItem("int-crm:geo", JSON.stringify(geo));
            } catch {}
            return geo;
          }
        } catch {
          // try next provider
        }
      }
      return { ip: null, city: null };
    })();
  }
  return geoPromise;
}

export async function sbAddHistory(entry: {
  module: HistoryModuleDb;
  actionEn: string;
  actionAr?: string;
  targetTable?: string;
  targetId?: string;
  targetEn?: string;
  targetAr?: string;
  detailsEn?: string;
  detailsAr?: string;
}) {
  if (!currentProfileId) return;
  const geo = await getClientGeoInfo();
  const basePayload = {
    module: entry.module as any,
    action_en: entry.actionEn,
    action_ar: entry.actionAr ?? entry.actionEn,
    actor_id: currentProfileId,
    target_table: entry.targetTable ?? null,
    target_id: entry.targetId ?? null,
    target_en: entry.targetEn ?? null,
    target_ar: entry.targetAr ?? null,
    details_en: entry.detailsEn ?? null,
    details_ar: entry.detailsAr ?? null,
  };
  const { error } = await supabase.from("history").insert({
    ...basePayload,
    ip_address: geo.ip,
    city: geo.city,
  } as any);
  if (error) {
    // Fallback if ip_address/city columns haven't been migrated yet
    const msg = `${error.code ?? ""} ${error.message ?? ""}`;
    if (msg.includes("PGRST204") || msg.includes("42703") || msg.includes("ip_address") || msg.includes("city")) {
      const { error: fallbackErr } = await supabase.from("history").insert(basePayload);
      if (fallbackErr) console.warn("[supabase] sbAddHistory failed", fallbackErr);
      return;
    }
    console.warn("[supabase] sbAddHistory failed", error);
  }
}

// Client-side validation mirroring the DB validate_profile_fields() trigger.
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[0-9 +()\-]{6,25}$/;

export function validateProfilePatch(
  patch: Partial<AppUser>,
  opts?: { selfProfileId?: string },
): string | null {
  if (patch.email !== undefined) {
    const v = (patch.email ?? "").trim();
    if (!v) return "Email is required";
    if (!EMAIL_RE.test(v)) return "Email is not a valid address";
  }
  if (patch.phone !== undefined && patch.phone && !PHONE_RE.test(patch.phone)) {
    return "Phone must be 6-25 chars (digits, spaces, + - ( ))";
  }
  if (patch.locationEn !== undefined && patch.locationEn && patch.locationEn.length > 120) {
    return "Location (EN) must be 120 characters or less";
  }
  if (patch.locationAr !== undefined && patch.locationAr && patch.locationAr.length > 120) {
    return "Location (AR) must be 120 characters or less";
  }
  if (patch.managerId !== undefined && patch.managerId) {
    if (!isUuid(patch.managerId)) return "Manager reference is invalid";
    if (opts?.selfProfileId && patch.managerId === opts.selfProfileId)
      return "A user cannot be their own manager";
  }
  return null;
}

export async function sbUpdateProfile(profileId: string | undefined, patch: Partial<AppUser>) {
  if (!profileId || !isUuid(profileId)) return;
  const err = validateProfilePatch(patch, { selfProfileId: profileId });
  if (err) {
    toast.error(err);
    throw new Error(err);
  }
  const row: Record<string, any> = {};
  if (patch.name !== undefined) row.full_name_en = patch.name;
  if (patch.nameAr !== undefined) row.full_name_ar = patch.nameAr || null;
  if (patch.email !== undefined) row.email = patch.email.trim();
  if (patch.phone !== undefined) row.phone = patch.phone || null;
  if (patch.titleEn !== undefined) row.title_en = patch.titleEn || null;
  if (patch.titleAr !== undefined) row.title_ar = patch.titleAr || null;
  if (patch.departmentEn !== undefined) row.department_en = patch.departmentEn || null;
  if (patch.departmentAr !== undefined) row.department_ar = patch.departmentAr || null;
  if (patch.locationEn !== undefined) row.location_en = patch.locationEn || null;
  if (patch.locationAr !== undefined) row.location_ar = patch.locationAr || null;
  if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl || null;
  if (patch.targetType !== undefined) row.target_type = patch.targetType;
  if (patch.targetValue !== undefined) row.target_value = patch.targetValue;
  if ((patch as any).annualTarget !== undefined) {
    row.target_value = Number((patch as any).annualTarget);
    row.annual_target = Number((patch as any).annualTarget);
  }
  if ((patch as any).q1Target !== undefined) row.q1_target = Number((patch as any).q1Target);
  if ((patch as any).q2Target !== undefined) row.q2_target = Number((patch as any).q2Target);
  if ((patch as any).q3Target !== undefined) row.q3_target = Number((patch as any).q3Target);
  if ((patch as any).q4Target !== undefined) row.q4_target = Number((patch as any).q4Target);
  if ((patch as any).weeklyMeetingsTarget !== undefined)
    row.weekly_meetings_target = Number((patch as any).weeklyMeetingsTarget);
  if ((patch as any).monthlyActivitiesTarget !== undefined)
    row.monthly_activities_target = Number((patch as any).monthlyActivitiesTarget);
  if ((patch as any).activitiesWeek1Target !== undefined)
    row.activities_week1_target = Number((patch as any).activitiesWeek1Target);
  if ((patch as any).activitiesWeek2Target !== undefined)
    row.activities_week2_target = Number((patch as any).activitiesWeek2Target);
  if ((patch as any).activitiesWeek3Target !== undefined)
    row.activities_week3_target = Number((patch as any).activitiesWeek3Target);
  if ((patch as any).activitiesWeek4Target !== undefined)
    row.activities_week4_target = Number((patch as any).activitiesWeek4Target);
  if ((patch as any).activitiesTargetRecurring !== undefined)
    row.activities_target_recurring = Boolean((patch as any).activitiesTargetRecurring);
  if ((patch as any).activitiesTargetTypes !== undefined)
    row.activities_target_types = (patch as any).activitiesTargetTypes;
  if ((patch as any).startDate !== undefined) row.start_date = (patch as any).startDate || null;
  if (patch.skills !== undefined) row.skills = patch.skills;
  if (patch.active !== undefined) row.active = patch.active;
  if (patch.managerId !== undefined) row.manager_id = patch.managerId || null;
  if (Object.keys(row).length === 0) return;
  const { error } = await supabase
    .from("profiles")
    .update(row as any)
    .eq("id", profileId);
  if (error) {
    warn("Update profile", error);
    throw error;
  }
}

export async function sbUpdateActivitiesTarget(
  profileId: string,
  cfg: {
    monthlyTarget: number;
    week1Target: number;
    week2Target: number;
    week3Target: number;
    week4Target: number;
    repeatMonthly: boolean;
    activityTypes: string[];
  },
) {
  if (!isUuid(profileId)) return;
  const { error } = await supabase
    .from("profiles")
    .update({
      monthly_activities_target: cfg.monthlyTarget,
      activities_week1_target: cfg.week1Target,
      activities_week2_target: cfg.week2Target,
      activities_week3_target: cfg.week3Target,
      activities_week4_target: cfg.week4Target,
      activities_target_recurring: cfg.repeatMonthly,
      activities_target_types: cfg.activityTypes,
    })
    .eq("id", profileId);
  if (error) {
    warn("Update activities target", error);
    throw error;
  }
}

// ---------------- Role permissions ----------------
export async function sbSaveRolePermission(role: string, page: string, ops: string[]) {
  const row = {
    role: role as any,
    page,
    can_create: ops.includes("create"),
    can_read: ops.includes("read"),
    can_update: ops.includes("update"),
    can_delete: ops.includes("delete"),
  };
  const { error } = await supabase
    .from("role_permissions")
    .upsert(row as any, { onConflict: "role,page" });
  if (error) warn("Save role permission", error);
}

export async function sbUpdateOwnProfile(patch: Partial<Profile>) {
  if (!currentProfileId) return;
  const row: Record<string, any> = {};
  if (patch.name !== undefined) row.full_name_en = patch.name;
  if (patch.nameAr !== undefined) row.full_name_ar = patch.nameAr || null;
  if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl || null;
  if (patch.skills !== undefined) row.skills = patch.skills;
  if (Object.keys(row).length === 0) return;
  const { error } = await supabase
    .from("profiles")
    .update(row as any)
    .eq("id", currentProfileId);
  if (error) warn("Update profile", error);
}

export async function sbAssignRole(userId: string, role: UserRoleKey, previousRole?: UserRoleKey) {
  if (!isUuid(userId)) return;
  if (previousRole && previousRole !== role) {
    const { error: rmErr } = await supabase.rpc("admin_remove_role", {
      _user_id: userId,
      _role: previousRole as any,
    });
    if (rmErr) warn("Remove role", rmErr);
  }
  const { error } = await supabase.rpc("admin_assign_role", {
    _user_id: userId,
    _role: role as any,
  });
  if (error) warn("Assign role", error);
}

// ---------------- Notifications ----------------
export async function sbMarkNotificationRead(notifId: string) {
  if (!currentProfileId || !isUuid(notifId)) return;
  const { data, error } = await supabase
    .from("notifications")
    .select("unread_by")
    .eq("id", notifId)
    .maybeSingle();
  if (error || !data) return;
  const next = (data.unread_by ?? []).filter((id: string) => id !== currentProfileId);
  const { error: upErr } = await supabase
    .from("notifications")
    .update({ unread_by: next })
    .eq("id", notifId);
  if (upErr) warn("Mark notification read", upErr);
}

export async function sbMarkAllNotificationsRead() {
  if (!currentProfileId) return;
  const { data, error } = await supabase
    .from("notifications")
    .select("id,unread_by")
    .contains("unread_by", [currentProfileId]);
  if (error || !data) return;
  await Promise.all(
    data.map((n: any) => {
      const next = (n.unread_by ?? []).filter((id: string) => id !== currentProfileId);
      return supabase.from("notifications").update({ unread_by: next }).eq("id", n.id);
    }),
  );
}

export async function sbDismissNotification(notifId: string) {
  // Soft dismiss = mark as read for current user (no delete RLS).
  await sbMarkNotificationRead(notifId);
}

export async function sbMarkNotificationUnread(notifId: string) {
  if (!currentProfileId || !isUuid(notifId)) return;
  const { data, error } = await supabase
    .from("notifications")
    .select("unread_by")
    .eq("id", notifId)
    .maybeSingle();
  if (error || !data) return;
  const existing = (data.unread_by ?? []) as string[];
  if (existing.includes(currentProfileId)) return;
  const next = [...existing, currentProfileId];
  const { error: upErr } = await supabase
    .from("notifications")
    .update({ unread_by: next })
    .eq("id", notifId);
  if (upErr) warn("Mark notification unread", upErr);
}

export async function sbPushNotification(input: {
  type: "lead" | "chat" | "activity" | "attendance" | "quotation";
  titleEn: string;
  titleAr?: string;
  bodyEn?: string;
  bodyAr?: string;
  href?: string;
  audienceRoles?: ("admin" | "manager" | "finance" | "hr" | "employee")[];
  audience?: string[]; // profile ids
}) {
  const audience = input.audience ?? [];
  const { error } = await supabase.from("notifications").insert({
    type: input.type as any,
    title_en: input.titleEn,
    title_ar: input.titleAr ?? input.titleEn,
    body_en: input.bodyEn ?? "",
    body_ar: input.bodyAr ?? input.bodyEn ?? "",
    href: input.href ?? null,
    audience_roles: (input.audienceRoles ?? []) as any,
    audience,
    unread_by: audience,
    created_by: currentUserId,
  } as any);
  if (error) warn("Push notification", error);
}

export async function sbAddRegisteredAccount(acc: Omit<RegisteredAccount, "createdAt">) {
  if (!currentUserId) return;
  const { error } = await supabase.from("registered_accounts" as any).insert({
    id: acc.id,
    name: acc.name,
    type: acc.type,
    owner: acc.owner,
  });
  if (error) warn("add registered account", error);
}

export async function sbUpdateRegisteredAccount(id: string, updates: Partial<RegisteredAccount>) {
  if (!currentUserId) return;
  const payload: any = {};
  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.type !== undefined) payload.type = updates.type;
  if (updates.owner !== undefined) payload.owner = updates.owner;
  
  if (Object.keys(payload).length > 0) {
    const { error } = await supabase.from("registered_accounts").update(payload).eq("id", id);
    if (error) warn("update registered account", error);
  }
}

export async function sbDeleteRegisteredAccount(id: string) {
  if (!currentUserId) return;
  const { error } = await supabase.from("registered_accounts" as any).delete().eq("id", id);
  if (error) warn("delete registered account", error);
}

export async function sbSetRegisteredAccountsPublic(isPublic: boolean) {
  if (!currentUserId) return;
  const { error } = await supabase.from("system_settings" as any).upsert({
    key: "registered_accounts_public",
    value: isPublic,
  });
  if (error) warn("set registered accounts public", error);
}

export async function sbSaveLeadApprovalConfig(authorizedAdminIds: string[]): Promise<boolean> {
  if (!currentUserId) return false;
  const { error } = await supabase.from("system_settings" as any).upsert(
    {
      key: "lead_approval_config",
      value: { authorizedAdminIds },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
  if (error) {
    warn("save lead approval config", error);
    return false;
  }
  return true;
}

// ---------------- Admin Tasks ----------------
export async function sbAddAdminTask(task: any) {
  const { error } = await supabase.from("admin_tasks" as any).insert({
    id: task.id,
    title: task.title,
    details: task.details,
    date: task.date,
    status: task.status,
  });
  if (error) warn("Save admin task", error);
}

export async function sbUpdateAdminTaskStatus(id: string, status: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase
    .from("admin_tasks" as any)
    .update({ status })
    .eq("id", id);
  if (error) warn("Update admin task status", error);
}

export async function sbAddAdminTaskActivity(act: any) {
  const { error } = await supabase.from("admin_task_activities" as any).insert({
    id: act.id,
    task_id: act.taskId,
    ts: act.ts,
    actor: act.actor,
    details: act.details,
  });
  if (error) warn("Save admin task activity", error);
}

// ---------------- Catalog Items ----------------
export async function sbAddCatalogItem(item: any) {
  const { error } = await supabase.from("catalog_items" as any).insert({
    id: item.id,
    name: item.name,
    type: item.type,
    category: item.category,
    department: item.department || null,
    description: item.description,
    cost_price: item.costPrice,
  });
  if (error) warn("Save catalog item", error);
}

export async function sbUpdateCatalogItem(id: string, item: any) {
  if (!isUuid(id)) return;
  const { error } = await supabase
    .from("catalog_items" as any)
    .update({
      name: item.name,
      type: item.type,
      category: item.category,
      department: item.department || null,
      description: item.description,
      cost_price: item.costPrice,
    })
    .eq("id", id);
  if (error) warn("Update catalog item", error);
}

export async function sbDeleteCatalogItem(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase
    .from("catalog_items" as any)
    .delete()
    .eq("id", id);
  if (error) warn("Delete catalog item", error);
}

// ---------------- Catalog Categories ----------------
export async function sbAddCatalogCategory(cat: any) {
  const { error } = await supabase.from("catalog_categories" as any).insert({
    id: cat.id,
    name: cat.name,
    managers: cat.managers ? JSON.stringify(cat.managers) : "[]",
  });
  if (error) warn("Save catalog category", error);
}

export async function sbUpdateCatalogCategory(
  id: string,
  updates: { name?: string; managers?: any[] },
) {
  if (!isUuid(id)) return;
  const payload: any = {};
  if (updates.name !== undefined) payload.name = updates.name;
  if (updates.managers !== undefined) payload.managers = JSON.stringify(updates.managers);
  const { error } = await supabase
    .from("catalog_categories" as any)
    .update(payload)
    .eq("id", id);
  if (error) warn("Update catalog category", error);
}

export async function sbDeleteCatalogCategory(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase
    .from("catalog_categories" as any)
    .delete()
    .eq("id", id);
  if (error) warn("Delete catalog category", error);
}

// ---------------- Consultants ----------------
export async function sbAddConsultant(consultant: any) {
  const { error } = await supabase.from("consultants" as any).insert({
    id: consultant.id,
    full_name: consultant.fullName,
    phone: consultant.phone ?? null,
    email: consultant.email ?? null,
    address: consultant.address ?? null,
    status: consultant.status ?? "active",
  });
  if (error) warn("Save consultant", error);
}

export async function sbUpdateConsultant(id: string, updates: any) {
  if (!isUuid(id)) return;
  const payload: any = { updated_at: new Date().toISOString() };
  if (updates.fullName !== undefined) payload.full_name = updates.fullName;
  if (updates.phone !== undefined) payload.phone = updates.phone;
  if (updates.email !== undefined) payload.email = updates.email;
  if (updates.address !== undefined) payload.address = updates.address;
  if (updates.status !== undefined) payload.status = updates.status;

  const { error } = await supabase
    .from("consultants" as any)
    .update(payload)
    .eq("id", id);
  if (error) warn("Update consultant", error);
}

export async function sbDeleteConsultant(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase
    .from("consultants" as any)
    .delete()
    .eq("id", id);
  if (error) warn("Delete consultant", error);
}

