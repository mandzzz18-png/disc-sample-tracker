// ============================================================
// Disc Sample Tracker + Consumables Monitor
// ============================================================

let currentUser = null;
let discs = [];
let consumables = [];
let currentDiscId = null;
let currentConsumableId = null;
let currentFilter = "active";
let currentCFilter = "all";
let currentMainTab = "discs";

const CONSUMABLE_NAMES = [
  "EpoFix Resin",
  "Hardener",
  "220-Disc",
  "600-Disc",
  "1200-Disc",
  "Largo-Disc",
  "Dac-Disc (Mag-Ramda)",
  "Dur-Disc (Mag-Silk)",
  "Licone Oil",
  "Coating Graphite Sticks",
  "Largo-Suspension",
  "Dac-Suspension",
  "Dur-Suspension",
  "10mm Bottles",
  "15mm Bottles",
  "2ml Syringe",
  "5ml Syringe",
  "10ml Syringe",
  "Electric Mixer (Fine Prep)",
  "Skewers (Sticks)"
];

// ---------- Auth ----------
auth.onAuthStateChanged((user) => {
  if (user) {
    currentUser = user;
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("main-screen").classList.remove("hidden");
    document.getElementById("user-email").textContent = user.email;
    loadDiscs();
    loadConsumables();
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

// ---------- Main Tabs ----------
document.querySelectorAll(".main-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".main-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    currentMainTab = tab.dataset.tab;

    document.getElementById("discs-tab").classList.toggle("hidden", currentMainTab !== "discs");
    document.getElementById("consumables-tab").classList.toggle("hidden", currentMainTab !== "consumables");

    // Reset sub-views when switching
    if (currentMainTab === "discs") {
      showView("disc-list-view");
    } else {
      showConsumableView("consumables-list-view");
    }
  });
});

// ---------- Data Loading - Discs ----------
async function loadDiscs() {
  if (!currentUser) return;

  try {
    const snapshot = await db
      .collection("users")
      .doc(currentUser.uid)
      .collection("discs")
      .get();

    discs = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    let needsOrderMigration = false;
    discs.forEach((d, idx) => {
      if (d.runs && Array.isArray(d.runs)) {
        d.runs.sort((a, b) => a.date.localeCompare(b.date));
      } else {
        d.runs = [];
      }
      if (typeof d.order !== "number") {
        d.order = d.startDate ? new Date(d.startDate).getTime() : Date.now() - idx;
        needsOrderMigration = true;
      }
    });

    discs.sort((a, b) => a.order - b.order);

    if (needsOrderMigration) {
      await Promise.all(
        discs.map((d, i) => {
          d.order = i + 1;
          return db
            .collection("users")
            .doc(currentUser.uid)
            .collection("discs")
            .doc(d.id)
            .update({ order: d.order });
        })
      );
    }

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
    .map((d) => {
      const realIndex = discs.findIndex((x) => x.id === d.id);
      const isFirst = realIndex === 0;
      const isLast = realIndex === discs.length - 1;

      return `
    <div class="disc-card" data-id="${d.id}">
      <div class="disc-reorder">
        <button class="btn-reorder move-up" data-id="${d.id}" title="Move up" ${isFirst ? "disabled" : ""}>▲</button>
        <button class="btn-reorder move-down" data-id="${d.id}" title="Move down" ${isLast ? "disabled" : ""}>▼</button>
      </div>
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
    </div>`;
    })
    .join("");

  container.querySelectorAll(".disc-card").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest(".btn-reorder")) return;
      openDiscDetail(card.dataset.id);
    });
  });

  container.querySelectorAll(".move-up").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      moveDisc(btn.dataset.id, -1);
    });
  });
  container.querySelectorAll(".move-down").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      moveDisc(btn.dataset.id, 1);
    });
  });
}

async function moveDisc(id, direction) {
  const index = discs.findIndex((d) => d.id === id);
  if (index === -1) return;

  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= discs.length) return;

  const a = discs[index];
  const b = discs[newIndex];
  const tempOrder = a.order;
  a.order = b.order;
  b.order = tempOrder;

  discs[index] = b;
  discs[newIndex] = a;

  try {
    await Promise.all([
      db.collection("users").doc(currentUser.uid).collection("discs").doc(a.id).update({ order: a.order }),
      db.collection("users").doc(currentUser.uid).collection("discs").doc(b.id).update({ order: b.order }),
    ]);
    renderDiscList();
  } catch (err) {
    console.error(err);
    alert("Failed to reorder: " + err.message);
    await loadDiscs();
  }
}

document.querySelectorAll(".filter-tabs .tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    // Only handle disc filters when on discs tab
    if (currentMainTab !== "discs") return;
    document.querySelectorAll("#discs-tab .filter-tabs .tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    currentFilter = tab.dataset.filter;
    renderDiscList();
  });
});

// ---------- New Disc ----------
document.getElementById("new-disc-btn").addEventListener("click", () => {
  showView("new-disc-view");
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

  // Mapping of disc type → consumable name + units per box
  const discToConsumable = {
    "220": { name: "220-Disc", qty: 1 },
    "600": { name: "600-Disc", qty: 1 },
    "1200": { name: "1200-Disc", qty: 1 },
    "Largo": { name: "Largo-Disc", qty: 2 },
    "DAC": { name: "Dac-Disc (Mag-Ramda)", qty: 5 },
    "DUR": { name: "Dur-Disc (Mag-Silk)", qty: 5 },
  };

  const mapping = discToConsumable[type];
  let consumableUpdate = null;

  if (mapping) {
    const consumable = consumables.find((c) => c.name === mapping.name);
    if (consumable) {
      const currentQty = consumable.quantity || 0;
      if (currentQty < mapping.qty) {
        if (!confirm(`Not enough ${mapping.name} in stock (${currentQty} available, need ${mapping.qty}). Create disc anyway?`)) {
          return;
        }
      }
      const newQty = Math.max(0, currentQty - mapping.qty);
      const tx = {
        date: startDate,
        type: "use",
        amount: mapping.qty,
        notes: `Opened new ${type} disc`,
        createdAt: new Date().toISOString(),
      };
      consumableUpdate = {
        id: consumable.id,
        quantity: newQty,
        transactions: [...(consumable.transactions || []), tx],
      };
    }
  }

  const minOrder = discs.length > 0 ? Math.min(...discs.map((d) => d.order)) : 1;
  const newOrder = minOrder - 1;

  const newDisc = {
    type,
    startDate,
    comments,
    status: "active",
    totalSamples: 0,
    runs: [],
    order: newOrder,
    createdAt: new Date().toISOString(),
  };

  try {
    // Create the disc
    await db
      .collection("users")
      .doc(currentUser.uid)
      .collection("discs")
      .add(newDisc);

    // Deduct from consumable if applicable
    if (consumableUpdate) {
      await db
        .collection("users")
        .doc(currentUser.uid)
        .collection("consumables")
        .doc(consumableUpdate.id)
        .update({
          quantity: consumableUpdate.quantity,
          transactions: consumableUpdate.transactions,
        });
      await loadConsumables();
    }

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

  const discardBtn = document.getElementById("discard-btn");
  if (disc.status === "active") {
    discardBtn.classList.remove("hidden");
  } else {
    discardBtn.classList.add("hidden");
  }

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

  const groups = {};
  runs.forEach((run, index) => {
    if (!groups[run.date]) groups[run.date] = [];
    groups[run.date].push({ ...run, originalIndex: index });
  });

  const sortedDates = Object.keys(groups).sort();

  let cumulative = 0;
  let html = "";

  sortedDates.forEach((date) => {
    const dayRuns = groups[date];
    const dayTotal = dayRuns.reduce((sum, r) => sum + r.samples, 0);
    cumulative += dayTotal;

    html += `
      <tr class="day-summary">
        <td><strong>${formatDate(date)}</strong></td>
        <td><strong>${dayTotal}</strong></td>
        <td><strong>${cumulative}</strong></td>
        <td><strong>Daily total</strong></td>
        <td></td>
      </tr>`;

    dayRuns.forEach((run) => {
      html += `
        <tr class="run-detail" data-index="${run.originalIndex}">
          <td></td>
          <td>${run.samples}</td>
          <td></td>
          <td>${escapeHtml(run.comments || "—")}</td>
          <td class="actions-cell">
            <button class="btn-action edit-run" title="Edit samples">Edit</button>
            <button class="btn-action delete-run" title="Delete this run">Del</button>
          </td>
        </tr>`;
    });
  });

  tbody.innerHTML = html;

  tbody.querySelectorAll(".edit-run").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const row = e.target.closest("tr");
      const index = parseInt(row.dataset.index, 10);
      editRun(index);
    });
  });

  tbody.querySelectorAll(".delete-run").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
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
  const newSamples = prompt(
    `Change number of samples (currently ${run.samples}).\nEnter a number from 1 to 6:`,
    run.samples
  );

  if (newSamples === null) return;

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
    openDiscDetail(currentDiscId);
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

// ---------- Export Discs ----------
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

// ============================================================
// CONSUMABLES
// ============================================================

async function loadConsumables() {
  if (!currentUser) return;

  try {
    const snapshot = await db
      .collection("users")
      .doc(currentUser.uid)
      .collection("consumables")
      .get();

    consumables = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    // Seed if empty
    if (consumables.length === 0) {
      await seedConsumables();
      return; // seed reloads
    }

    // Sort by name
    consumables.sort((a, b) => a.name.localeCompare(b.name));

    renderConsumablesList();
  } catch (err) {
    console.error("Error loading consumables:", err);
    alert("Failed to load consumables.");
  }
}

async function seedConsumables() {
  if (!confirm("This will create the standard consumables list with 0 stock. Continue?")) return;

  try {
    const batch = db.batch();
    const col = db.collection("users").doc(currentUser.uid).collection("consumables");

    CONSUMABLE_NAMES.forEach((name) => {
      const ref = col.doc();
      batch.set(ref, {
        name,
        quantity: 0,
        unit: "",
        lowThreshold: 2,
        needsOrder: false,
        transactions: [],
        createdAt: new Date().toISOString(),
      });
    });

    await batch.commit();
    await loadConsumables();
  } catch (err) {
    console.error(err);
    alert("Failed to seed consumables: " + err.message);
  }
}

document.getElementById("seed-consumables-btn").addEventListener("click", async () => {
  if (!confirm("This will DELETE all existing consumable data and recreate the standard list. Continue?")) return;

  try {
    // Delete existing
    const snapshot = await db.collection("users").doc(currentUser.uid).collection("consumables").get();
    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    // Reseed
    await seedConsumables();
  } catch (err) {
    console.error(err);
    alert("Failed to reset: " + err.message);
  }
});

function renderConsumablesList() {
  const container = document.getElementById("consumables-list");
  let filtered = consumables;

  if (currentCFilter === "low") {
    filtered = consumables.filter((c) => (c.quantity || 0) <= (c.lowThreshold || 0) || c.needsOrder);
  }

  const lowCount = consumables.filter((c) => (c.quantity || 0) <= (c.lowThreshold || 0) || c.needsOrder).length;
  const summary = document.getElementById("consumables-summary");
  document.getElementById("low-stock-count").textContent = lowCount;
  summary.classList.toggle("hidden", lowCount === 0);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>No ${currentCFilter === "low" ? "low stock " : ""}consumables.</p>
        ${consumables.length === 0 ? '<p style="margin-top:0.5rem;font-size:0.9rem;">Use "Reset List" to load the standard items.</p>' : ""}
      </div>`;
    return;
  }

  container.innerHTML = filtered
    .map((c) => {
      const qty = c.quantity || 0;
      const thresh = c.lowThreshold || 0;
      const isLow = qty <= thresh;
      const needsOrder = !!c.needsOrder;
      const unit = c.unit ? ` ${escapeHtml(c.unit)}` : "";

      return `
      <div class="disc-card ${isLow || needsOrder ? "low-stock" : ""}" data-id="${c.id}">
        <div class="disc-card-left">
          <h3>${escapeHtml(c.name)}</h3>
          <div class="disc-meta">
            Threshold: ${thresh}${unit}
          </div>
          <span class="badge ${isLow ? "low" : "ok"}">${isLow ? "Low Stock" : "OK"}</span>
          ${needsOrder ? '<span class="badge low" style="margin-left:0.4rem;">Needs Order</span>' : ""}
        </div>
        <div class="disc-card-right">
          <label class="order-flag" title="Flag for ordering" onclick="event.stopPropagation()">
            <input type="checkbox" class="needs-order-check" data-id="${c.id}" ${needsOrder ? "checked" : ""} />
            Order
          </label>
          <div class="disc-total">${qty}<span>${unit || "units"}</span></div>
        </div>
      </div>`;
    })
    .join("");

  container.querySelectorAll(".disc-card").forEach((card) => {
    card.addEventListener("click", () => {
      openConsumableDetail(card.dataset.id);
    });
  });

  container.querySelectorAll(".needs-order-check").forEach((chk) => {
    chk.addEventListener("change", async (e) => {
      e.stopPropagation();
      const id = chk.dataset.id;
      const checked = chk.checked;
      try {
        await db.collection("users").doc(currentUser.uid).collection("consumables").doc(id).update({
          needsOrder: checked,
        });
        await loadConsumables();
      } catch (err) {
        alert("Failed to update flag: " + err.message);
        chk.checked = !checked;
      }
    });
  });
}

// Consumable filter tabs
document.querySelectorAll("#consumables-tab .filter-tabs .tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("#consumables-tab .filter-tabs .tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    currentCFilter = tab.dataset.cfilter;
    renderConsumablesList();
  });
});

function showConsumableView(viewId) {
  ["consumables-list-view", "consumable-detail-view"].forEach((id) => {
    document.getElementById(id).classList.add("hidden");
  });
  document.getElementById(viewId).classList.remove("hidden");
}

function openConsumableDetail(id) {
  currentConsumableId = id;
  const item = consumables.find((c) => c.id === id);
  if (!item) return;

  document.getElementById("consumable-detail-title").textContent = item.name;
  document.getElementById("consumable-qty").textContent = item.quantity || 0;
  document.getElementById("consumable-unit").textContent = item.unit || "";
  document.getElementById("threshold-input").value = item.lowThreshold || 0;
  document.getElementById("unit-input").value = item.unit || "";

  const isLow = (item.quantity || 0) <= (item.lowThreshold || 0);
  const statusEl = document.getElementById("consumable-status");
  statusEl.textContent = isLow ? "Low Stock" : "OK";
  statusEl.className = `value badge ${isLow ? "low" : "ok"}`;

  // Needs order checkbox in detail
  let orderBox = document.getElementById("detail-needs-order");
  if (!orderBox) {
    const grid = document.querySelector("#consumable-detail-view .detail-grid");
    const div = document.createElement("div");
    div.innerHTML = `
      <span class="label">Needs Order</span>
      <label class="order-flag" style="margin-top:0.3rem;">
        <input type="checkbox" id="detail-needs-order" />
        Flag for ordering
      </label>`;
    grid.appendChild(div);
    orderBox = document.getElementById("detail-needs-order");
  }
  orderBox.checked = !!item.needsOrder;
  orderBox.onchange = async () => {
    try {
      await db.collection("users").doc(currentUser.uid).collection("consumables").doc(currentConsumableId).update({
        needsOrder: orderBox.checked,
      });
      await loadConsumables();
      openConsumableDetail(currentConsumableId);
    } catch (err) {
      alert("Failed: " + err.message);
      orderBox.checked = !orderBox.checked;
    }
  };

  // Hide all forms
  ["add-stock-form", "open-box-form", "use-stock-form", "adjust-stock-form"].forEach((fid) => {
    document.getElementById(fid).classList.add("hidden");
  });

  renderTransactions(item);
  showConsumableView("consumable-detail-view");
}

document.getElementById("back-from-consumable").addEventListener("click", () => {
  currentConsumableId = null;
  showConsumableView("consumables-list-view");
});

function renderTransactions(item) {
  const tbody = document.getElementById("transactions-tbody");
  const txs = [...(item.transactions || [])].sort((a, b) => b.date.localeCompare(a.date));

  if (txs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1.5rem;">No history yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = txs
    .map((tx) => {
      const sign = tx.type === "use" ? "-" : tx.type === "adjust" ? "" : "+";
      const amountStr = tx.type === "adjust" ? `${tx.amount}` : `${sign}${tx.amount}`;
      return `
        <tr>
          <td>${formatDate(tx.date)}</td>
          <td>${escapeHtml(tx.type)}</td>
          <td>${amountStr}</td>
          <td>${escapeHtml(tx.notes || "—")}</td>
        </tr>`;
    })
    .join("");
}

// Threshold & Unit save
document.getElementById("save-threshold-btn").addEventListener("click", async () => {
  const item = consumables.find((c) => c.id === currentConsumableId);
  if (!item) return;
  const val = parseInt(document.getElementById("threshold-input").value, 10);
  if (isNaN(val) || val < 0) {
    alert("Enter a valid threshold (≥ 0).");
    return;
  }
  try {
    await db.collection("users").doc(currentUser.uid).collection("consumables").doc(currentConsumableId).update({
      lowThreshold: val,
    });
    await loadConsumables();
    openConsumableDetail(currentConsumableId);
  } catch (err) {
    alert("Failed: " + err.message);
  }
});

document.getElementById("save-unit-btn").addEventListener("click", async () => {
  const item = consumables.find((c) => c.id === currentConsumableId);
  if (!item) return;
  const unit = document.getElementById("unit-input").value.trim();
  try {
    await db.collection("users").doc(currentUser.uid).collection("consumables").doc(currentConsumableId).update({
      unit,
    });
    await loadConsumables();
    openConsumableDetail(currentConsumableId);
  } catch (err) {
    alert("Failed: " + err.message);
  }
});

// Form toggles
document.getElementById("add-stock-btn").addEventListener("click", () => {
  hideAllTxForms();
  document.getElementById("add-stock-form").classList.remove("hidden");
  document.getElementById("add-date").value = todayISO();
  document.getElementById("add-qty").value = "";
  document.getElementById("add-notes").value = "";
});

document.getElementById("open-box-btn").addEventListener("click", () => {
  hideAllTxForms();
  document.getElementById("open-box-form").classList.remove("hidden");
  document.getElementById("open-date").value = todayISO();
  document.getElementById("open-qty").value = "";
  document.getElementById("open-notes").value = "";
});

document.getElementById("use-stock-btn").addEventListener("click", () => {
  hideAllTxForms();
  document.getElementById("use-stock-form").classList.remove("hidden");
  document.getElementById("use-date").value = todayISO();
  document.getElementById("use-qty").value = "";
  document.getElementById("use-notes").value = "";
});

document.getElementById("adjust-stock-btn").addEventListener("click", () => {
  hideAllTxForms();
  document.getElementById("adjust-stock-form").classList.remove("hidden");
  document.getElementById("adjust-date").value = todayISO();
  const item = consumables.find((c) => c.id === currentConsumableId);
  document.getElementById("adjust-qty").value = item ? item.quantity || 0 : 0;
  document.getElementById("adjust-notes").value = "";
});

document.querySelectorAll(".cancel-form").forEach((btn) => {
  btn.addEventListener("click", hideAllTxForms);
});

function hideAllTxForms() {
  ["add-stock-form", "open-box-form", "use-stock-form", "adjust-stock-form"].forEach((id) => {
    document.getElementById(id).classList.add("hidden");
  });
}

// Save transactions
document.getElementById("save-add-btn").addEventListener("click", async () => {
  await saveTransaction("add", "add-qty", "add-date", "add-notes");
});

document.getElementById("save-open-btn").addEventListener("click", async () => {
  await saveTransaction("open", "open-qty", "open-date", "open-notes");
});

document.getElementById("save-use-btn").addEventListener("click", async () => {
  await saveTransaction("use", "use-qty", "use-date", "use-notes");
});

document.getElementById("save-adjust-btn").addEventListener("click", async () => {
  const item = consumables.find((c) => c.id === currentConsumableId);
  if (!item) return;
  const newQty = parseInt(document.getElementById("adjust-qty").value, 10);
  const date = document.getElementById("adjust-date").value;
  const notes = document.getElementById("adjust-notes").value.trim();

  if (isNaN(newQty) || newQty < 0 || !date) {
    alert("Enter a valid quantity and date.");
    return;
  }

  const delta = newQty - (item.quantity || 0);
  const tx = {
    date,
    type: "adjust",
    amount: newQty,
    delta,
    notes,
    createdAt: new Date().toISOString(),
  };

  const updatedTx = [...(item.transactions || []), tx];

  try {
    await db.collection("users").doc(currentUser.uid).collection("consumables").doc(currentConsumableId).update({
      quantity: newQty,
      transactions: updatedTx,
    });
    await loadConsumables();
    openConsumableDetail(currentConsumableId);
  } catch (err) {
    alert("Failed: " + err.message);
  }
});

async function saveTransaction(type, qtyId, dateId, notesId) {
  const item = consumables.find((c) => c.id === currentConsumableId);
  if (!item) return;

  const amount = parseInt(document.getElementById(qtyId).value, 10);
  const date = document.getElementById(dateId).value;
  const notes = document.getElementById(notesId).value.trim();

  if (isNaN(amount) || amount < 1 || !date) {
    alert("Enter a valid quantity (≥ 1) and date.");
    return;
  }

  let newQty = item.quantity || 0;
  if (type === "add" || type === "open") {
    newQty += amount;
  } else if (type === "use") {
    if (amount > newQty) {
      alert("Cannot use more than current stock.");
      return;
    }
    newQty -= amount;
  }

  const tx = {
    date,
    type,
    amount,
    notes,
    createdAt: new Date().toISOString(),
  };

  const updatedTx = [...(item.transactions || []), tx];

  try {
    await db.collection("users").doc(currentUser.uid).collection("consumables").doc(currentConsumableId).update({
      quantity: newQty,
      transactions: updatedTx,
    });
    await loadConsumables();
    openConsumableDetail(currentConsumableId);
  } catch (err) {
    alert("Failed: " + err.message);
  }
}

// Export consumables
document.getElementById("export-consumables-btn").addEventListener("click", () => {
  if (consumables.length === 0) {
    alert("No consumables to export.");
    return;
  }

  const rows = [
    ["Consumables Stock Export"],
    ["Exported", new Date().toISOString()],
    [],
    ["Name", "Current Qty", "Unit", "Low Threshold", "Status", "Last Transaction Date", "Last Type", "Last Amount", "Last Notes"],
  ];

  consumables.forEach((c) => {
    const txs = c.transactions || [];
    const last = txs.length > 0 ? txs[txs.length - 1] : null;
    const isLow = (c.quantity || 0) <= (c.lowThreshold || 0);
    rows.push([
      c.name,
      c.quantity || 0,
      c.unit || "",
      c.lowThreshold || 0,
      isLow ? "LOW" : "OK",
      last ? last.date : "",
      last ? last.type : "",
      last ? last.amount : "",
      last ? last.notes || "" : "",
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Consumables");
  XLSX.writeFile(wb, `consumables-export-${todayISO()}.xlsx`);
});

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
