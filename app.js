// ============================================================
// Disc Sample Tracker - Main Application Logic
// ============================================================

let currentUser = null;
let discs = [];
let currentDiscId = null;
let currentFilter = "active";

// ---------- Auth ----------
auth.onAuthStateChanged((user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("main-screen").classList.remove("hidden");
    document.getElementById("user-email").textContent = user.email;
    loadDiscs();
  } else {
    currentUser = null;
    document.getElementById("auth-screen").classList.remove("hidden");
    document.getElementById("main-screen").classList.add("hidden");
  }
});

document.getElementById("login-btn").addEventListener("click", async () => {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const errorEl = document.getElementById("auth-error");
  errorEl.classList.add("hidden");

  if (!email || !password) {
    showAuthError("Please enter email and password.");
    return;
  }

  try {
    await auth.signInWithEmailAndPassword(email, password);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById("signup-btn").addEventListener("click", async () => {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const errorEl = document.getElementById("auth-error");
  errorEl.classList.add("hidden");

  if (!email || !password) {
    showAuthError("Please enter email and password.");
    return;
  }
  if (password.length < 6) {
    showAuthError("Password must be at least 6 characters.");
    return;
  }

  try {
    await auth.createUserWithEmailAndPassword(email, password);
  } catch (err) {
    showAuthError(err.message);
  }
});

document.getElementById("logout-btn").addEventListener("click", () => {
  auth.signOut();
});

function showAuthError(msg) {
  const el = document.getElementById("auth-error");
  el.textContent = msg;
  el.classList.remove("hidden");
}

// ---------- Data Loading ----------
async function loadDiscs() {
  if (!currentUser) return;

  try {
    const snapshot = await db
      .collection("users")
      .doc(currentUser.uid)
      .collection("discs")
      .orderBy("startDate", "desc")
      .get();

    discs = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    // Ensure runs are sorted by date
    discs.forEach((d) => {
      if (d.runs && Array.isArray(d.runs)) {
        d.runs.sort((a, b) => a.date.localeCompare(b.date));
      } else {
        d.runs = [];
      }
    });

    renderDiscList();
  } catch (err) {
    console.error("Error loading discs:", err);
    alert("Failed to load discs. Check Firebase config and rules.");
  }
}

// ---------- Disc List ----------
function renderDiscList() {
  const container = document.getElementById("disc-list");
  let filtered = discs;

  if (currentFilter === "active") {
    filtered = discs.filter((d) => d.status === "active");
  } else if (currentFilter === "discarded") {
    filtered = discs.filter((d) => d.status === "discarded");
  }

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>No ${currentFilter === "all" ? "" : currentFilter} discs yet.</p>
        <p style="margin-top:0.5rem;font-size:0.9rem;">Click "+ New Disc" to get started.</p>
      </div>`;
    return;
  }

  container.innerHTML = filtered
    .map(
      (d) => `
    <div class="disc-card" data-id="${d.id}">
      <div class="disc-card-left">
        <h3>${escapeHtml(d.type)}</h3>
        <div class="disc-meta">
          Opened ${formatDate(d.startDate)}
          ${d.status === "discarded" && d.endDate ? ` · Closed ${formatDate(d.endDate)}` : ""}
        </div>
        <span class="badge ${d.status}">${d.status}</span>
      </div>
      <div class="disc-card-right">
        <div class="disc-total">${d.totalSamples || 0}<span>samples</span></div>
      </div>
    </div>`
    )
    .join("");

  // Click handlers
  container.querySelectorAll(".disc-card").forEach((card) => {
    card.addEventListener("click", () => {
      openDiscDetail(card.dataset.id);
    });
  });
}

// Filter tabs
document.querySelectorAll(".filter-tabs .tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".filter-tabs .tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    currentFilter = tab.dataset.filter;
    renderDiscList();
  });
});

// ---------- New Disc ----------
document.getElementById("new-disc-btn").addEventListener("click", () => {
  showView("new-disc-view");
  // Default start date to today
  document.getElementById("start-date").value = todayISO();
  document.getElementById("disc-type").value = "";
  document.getElementById("disc-comments").value = "";
});

document.getElementById("back-from-new").addEventListener("click", () => {
  showView("disc-list-view");
});

document.getElementById("new-disc-form").addEventListener("submit", async (e) => {
  e.preventDefault();

  const type = document.getElementById("disc-type").value;
  const startDate = document.getElementById("start-date").value;
  const comments = document.getElementById("disc-comments").value.trim();

  if (!type || !startDate) return;

  const newDisc = {
    type,
    startDate,
    comments,
    status: "active",
    totalSamples: 0,
    runs: [],
    createdAt: new Date().toISOString(),
  };

  try {
    await db
      .collection("users")
      .doc(currentUser.uid)
      .collection("discs")
      .add(newDisc);

    await loadDiscs();
    showView("disc-list-view");
  } catch (err) {
    console.error(err);
    alert("Failed to create disc: " + err.message);
  }
});

// ---------- Disc Detail ----------
function openDiscDetail(id) {
  currentDiscId = id;
  const disc = discs.find((d) => d.id === id);
  if (!disc) return;

  document.getElementById("detail-title").textContent = `${disc.type} Disc`;
  document.getElementById("detail-type").textContent = disc.type;
  document.getElementById("detail-status").textContent = disc.status;
  document.getElementById("detail-status").className = `value badge ${disc.status}`;
  document.getElementById("detail-start").textContent = formatDate(disc.startDate);
  document.getElementById("detail-total").textContent = disc.totalSamples || 0;

  const commentsBox = document.getElementById("detail-comments-box");
  if (disc.comments) {
    document.getElementById("detail-comments").textContent = disc.comments;
    commentsBox.classList.remove("hidden");
  } else {
    commentsBox.classList.add("hidden");
  }

  // Show/hide discard button
  const discardBtn = document.getElementById("discard-btn");
  if (disc.status === "active") {
    discardBtn.classList.remove("hidden");
  } else {
    discardBtn.classList.add("hidden");
  }

  // Hide add-run form
  document.getElementById("add-run-form").classList.add("hidden");

  renderRunsTable(disc);
  showView("disc-detail-view");
}

document.getElementById("back-from-detail").addEventListener("click", () => {
  currentDiscId = null;
  showView("disc-list-view");
});

function renderRunsTable(disc) {
  const tbody = document.getElementById("runs-tbody");
  const runs = disc.runs || [];

  if (runs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1.5rem;">No runs logged yet.</td></tr>`;
    return;
  }

  // Group runs by date
  const groups = {};
  runs.forEach((run, index) => {
    if (!groups[run.date]) groups[run.date] = [];
    groups[run.date].push({ ...run, originalIndex: index });
  });

  // Sort dates oldest → newest
  const sortedDates = Object.keys(groups).sort();

  let cumulative = 0;
  let html = "";

  sortedDates.forEach((date) => {
    const dayRuns = groups[date];
    const dayTotal = dayRuns.reduce((sum, r) => sum + r.samples, 0);
    cumulative += dayTotal;

    // Daily summary row
    html += `
      <tr class="day-summary">
        <td><strong>${formatDate(date)}</strong></td>
        <td><strong>${dayTotal}</strong></td>
        <td><strong>${cumulative}</strong></td>
        <td><strong>Daily total</strong></td>
        <td></td>
      </tr>`;

    // Individual runs under the day
    dayRuns.forEach((run) => {
      html += `
        <tr class="run-detail" data-index="${run.originalIndex}">
          <td></td>
          <td>${run.samples}</td>
          <td></td>
          <td>${escapeHtml(run.comments || "—")}</td>
          <td class="actions-cell">
            <button class="btn-icon edit-run" title="Edit">✎</button>
            <button class="btn-icon delete-run" title="Delete">✕</button>
          </td>
        </tr>`;
    });
  });

  tbody.innerHTML = html;

  // Attach event listeners for edit / delete
  tbody.querySelectorAll(".edit-run").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const row = e.target.closest("tr");
      const index = parseInt(row.dataset.index, 10);
      editRun(index);
    });
  });

  tbody.querySelectorAll(".delete-run").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const row = e.target.closest("tr");
      const index = parseInt(row.dataset.index, 10);
      deleteRun(index);
    });
  });
}

async function editRun(index) {
  const disc = discs.find((d) => d.id === currentDiscId);
  if (!disc || !disc.runs[index]) return;

  const run = disc.runs[index];
  const newSamples = prompt(`Change number of samples (currently ${run.samples}). Enter a number from 1 to 6:`, run.samples);

  if (newSamples === null) return; // cancelled

  const samples = parseInt(newSamples, 10);
  if (isNaN(samples) || samples < 1 || samples > 6) {
    alert("Please enter a number between 1 and 6.");
    return;
  }

  const updatedRuns = [...disc.runs];
  updatedRuns[index] = { ...run, samples };
  const newTotal = updatedRuns.reduce((sum, r) => sum + r.samples, 0);

  try {
    await db.collection("users").doc(currentUser.uid).collection("discs").doc(currentDiscId).update({
      runs: updatedRuns,
      totalSamples: newTotal,
    });
    await loadDiscs();
    openDiscDetail(currentDiscId);
  } catch (err) {
    console.error(err);
    alert("Failed to update run: " + err.message);
  }
}

async function deleteRun(index) {
  const disc = discs.find((d) => d.id === currentDiscId);
  if (!disc || !disc.runs[index]) return;

  if (!confirm("Delete this sample entry?")) return;

  const updatedRuns = disc.runs.filter((_, i) => i !== index);
  const newTotal = updatedRuns.reduce((sum, r) => sum + r.samples, 0);

  try {
    await db.collection("users").doc(currentUser.uid).collection("discs").doc(currentDiscId).update({
      runs: updatedRuns,
      totalSamples: newTotal,
    });
    await loadDiscs();
    openDiscDetail(currentDiscId);
  } catch (err) {
    console.error(err);
    alert("Failed to delete run: " + err.message);
  }
}

// ---------- Add Run ----------
document.getElementById("add-run-btn").addEventListener("click", () => {
  const form = document.getElementById("add-run-form");
  form.classList.remove("hidden");
  document.getElementById("run-date").value = todayISO();
  document.getElementById("run-samples").value = "1";
  document.getElementById("run-comments").value = "";
});

document.getElementById("cancel-run-btn").addEventListener("click", () => {
  document.getElementById("add-run-form").classList.add("hidden");
});

document.getElementById("save-run-btn").addEventListener("click", async () => {
  const disc = discs.find((d) => d.id === currentDiscId);
  if (!disc || disc.status !== "active") return;

  const date = document.getElementById("run-date").value;
  const samples = parseInt(document.getElementById("run-samples").value, 10);
  const comments = document.getElementById("run-comments").value.trim();

  if (!date || !samples || samples < 1 || samples > 6) {
    alert("Please select a valid date and sample count (1–6).");
    return;
  }

  const newRun = {
    date,
    samples,
    comments,
    createdAt: new Date().toISOString(),
  };

  const updatedRuns = [...(disc.runs || []), newRun];
  updatedRuns.sort((a, b) => a.date.localeCompare(b.date));

  const newTotal = updatedRuns.reduce((sum, r) => sum + r.samples, 0);

  try {
    await db
      .collection("users")
      .doc(currentUser.uid)
      .collection("discs")
      .doc(currentDiscId)
      .update({
        runs: updatedRuns,
        totalSamples: newTotal,
      });

    await loadDiscs();
    openDiscDetail(currentDiscId); // refresh view
    document.getElementById("add-run-form").classList.add("hidden");
  } catch (err) {
    console.error(err);
    alert("Failed to save run: " + err.message);
  }
});

// ---------- Discard Disc ----------
document.getElementById("discard-btn").addEventListener("click", async () => {
  if (!confirm("Mark this disc as discarded? You can still view its history.")) return;

  try {
    await db
      .collection("users")
      .doc(currentUser.uid)
      .collection("discs")
      .doc(currentDiscId)
      .update({
        status: "discarded",
        endDate: todayISO(),
      });

    await loadDiscs();
    openDiscDetail(currentDiscId);
  } catch (err) {
    console.error(err);
    alert("Failed to update disc: " + err.message);
  }
});

// ---------- Export ----------
document.getElementById("export-disc-btn").addEventListener("click", () => {
  const disc = discs.find((d) => d.id === currentDiscId);
  if (!disc) return;
  exportDiscToExcel(disc);
});

document.getElementById("export-all-btn").addEventListener("click", () => {
  if (discs.length === 0) {
    alert("No discs to export.");
    return;
  }
  exportAllToExcel();
});

function exportDiscToExcel(disc) {
  const rows = [
    ["Disc Sample Tracker - Export"],
    [],
    ["Disc Type", disc.type],
    ["Status", disc.status],
    ["Start Date", disc.startDate],
    ["End Date", disc.endDate || ""],
    ["Total Samples", disc.totalSamples || 0],
    ["Comments", disc.comments || ""],
    [],
    ["Date", "Samples", "Cumulative", "Comments"],
  ];

  let cumulative = 0;
  (disc.runs || []).forEach((run) => {
    cumulative += run.samples;
    rows.push([run.date, run.samples, cumulative, run.comments || ""]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Disc History");
  XLSX.writeFile(wb, `disc-${disc.type}-${disc.startDate}.xlsx`);
}

function exportAllToExcel() {
  const rows = [
    ["Disc Sample Tracker - Full Export"],
    ["Exported", new Date().toISOString()],
    [],
    ["Type", "Status", "Start Date", "End Date", "Total Samples", "Comments", "Run Date", "Run Samples", "Run Comments"],
  ];

  discs.forEach((disc) => {
    if (!disc.runs || disc.runs.length === 0) {
      rows.push([
        disc.type,
        disc.status,
        disc.startDate,
        disc.endDate || "",
        disc.totalSamples || 0,
        disc.comments || "",
        "",
        "",
        "",
      ]);
    } else {
      disc.runs.forEach((run, idx) => {
        rows.push([
          idx === 0 ? disc.type : "",
          idx === 0 ? disc.status : "",
          idx === 0 ? disc.startDate : "",
          idx === 0 ? disc.endDate || "" : "",
          idx === 0 ? disc.totalSamples || 0 : "",
          idx === 0 ? disc.comments || "" : "",
          run.date,
          run.samples,
          run.comments || "",
        ]);
      });
    }
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "All Discs");
  XLSX.writeFile(wb, `disc-tracker-export-${todayISO()}.xlsx`);
}

// ---------- Helpers ----------
function showView(viewId) {
  ["disc-list-view", "new-disc-view", "disc-detail-view"].forEach((id) => {
    document.getElementById(id).classList.add("hidden");
  });
  document.getElementById(viewId).classList.remove("hidden");
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
