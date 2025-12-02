const API_BASE = "https://backendse-2.vercel.app/api";

const $ = (sel, parent = document) => parent.querySelector(sel);
const $$ = (sel, parent = document) => parent.querySelectorAll(sel);

const uiState = {
  roomSearch: "",
  roomFilter: "all",
  guestSearch: "",
  bookingSearch: "",
  bookingFilter: "all",
};

async function api(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
    },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed: ${res.status}`);
  }
  return res.json();
}

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toISOString().split("T")[0];
}

function calcNights(checkIn, checkOut) {
  const inD = new Date(checkIn);
  const outD = new Date(checkOut);
  if (Number.isNaN(inD) || Number.isNaN(outD)) return 0;
  const diff = (outD - inD) / (1000 * 60 * 60 * 24);
  return diff > 0 ? diff : 0;
}

let rooms = [];
let guests = [];
let bookings = [];

function renderRooms() {
  const term = uiState.roomSearch.toLowerCase();
  const filtered = rooms.filter((room) => {
    const searchMatch =
      !term ||
      String(room.number).toLowerCase().includes(term) ||
      (room.type || "").toLowerCase().includes(term);
    const statusMatch = uiState.roomFilter === "all" || room.status === uiState.roomFilter;
    return searchMatch && statusMatch;
  });

  const tbody = $("#rooms-table");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty">No rooms found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (room) => `
      <tr data-id="${room._id}">
        <td>${room.number}</td>
        <td>${room.type || "-"}</td>
        <td>${room.status || "Available"}</td>
        <td>${room.price ?? "-"}</td>
        <td>-</td>
        <td>
          <button class="link-btn" data-action="edit-room">Edit</button>
          <button class="link-btn" data-action="delete-room">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderGuests() {
  const term = uiState.guestSearch.toLowerCase();
  const filtered = guests.filter((g) => {
    const blob = `${g.name} ${g.email} ${g.phone}`.toLowerCase();
    return !term || blob.includes(term);
  });

  const tbody = $("#guests-table");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty">No guests found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (g) => `
      <tr data-id="${g._id}">
        <td>${g.name}</td>
        <td>${g.email}</td>
        <td>${g.phone}</td>
        <td>-</td>
        <td>
          <button class="link-btn" data-action="edit-guest">Edit</button>
          <button class="link-btn" data-action="delete-guest">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderBookings() {
  const term = uiState.bookingSearch.toLowerCase();

  const enriched = bookings.map((b) => {
    const guest = guests.find((g) => g._id === b.guestId) || {};
    const room = rooms.find((r) => r._id === b.roomId) || {};
    return { ...b, guest, room };
  });

  const filtered = enriched.filter((b) => {
    const blob = `${b.guest.name || ""} ${b.guest.email || ""} ${b.room.number || ""}`.toLowerCase();
    if (term && !blob.includes(term)) return false;
    if (uiState.bookingFilter === "all") return true;
    return (b.status || "").toLowerCase() === uiState.bookingFilter;
  });

  const tbody = $("#bookings-table");
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty">No bookings found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((b) => {
      const nights = calcNights(b.checkIn, b.checkOut);
      const total =
        nights && b.room && typeof b.room.price === "number"
          ? (b.room.price * nights).toFixed(2)
          : "-";
      return `
      <tr data-id="${b._id}">
        <td>${b.guest.name || "-"}</td>
        <td>${b.room.number != null ? `Room ${b.room.number}` : "-"}</td>
        <td>${formatDate(b.checkIn)} → ${formatDate(b.checkOut)}</td>
        <td>${nights}</td>
        <td>${total}</td>
        <td>${b.status || "-"}</td>
        <td>
          <button class="link-btn" data-action="delete-booking">Delete</button>
        </td>
      </tr>
    `;
    })
    .join("");
}

function populateSelects() {
  const guestSel = $("#booking-guest");
  const roomSel = $("#booking-room");

  guestSel.innerHTML =
    `<option value="">Select guest</option>` +
    guests
      .map((g) => `<option value="${g._id}">${g.name} (${g.email})</option>`)
      .join("");

  roomSel.innerHTML =
    `<option value="">Select room</option>` +
    rooms
      .map((r) => `<option value="${r._id}">Room ${r.number} · ${r.type || ""} (${r.status || "Available"})</option>`)
      .join("");
}

async function loadAll() {
  try {
    [rooms, guests, bookings] = await Promise.all([
      api("/rooms"),
      api("/guests"),
      api("/bookings"),
    ]);
    renderRooms();
    renderGuests();
    renderBookings();
    populateSelects();
  } catch (err) {
    console.error(err);
    alert("Failed to load data from backend. Is the server running?");
  }
}

function wireNavigation() {
  $$(".nav-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".nav-link").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $$(".view").forEach((v) => v.classList.remove("active-view"));
      const target = document.getElementById(btn.dataset.target);
      if (target) target.classList.add("active-view");
    });
  });
}

function wireForms() {
  $("#room-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      number: Number(fd.get("number")),
      type: fd.get("type"),
      price: Number(fd.get("rate")),
      status: fd.get("status") || "Available",
    };
    const id = e.target.dataset.editId;
    try {
      if (id) {
        await api(`/rooms/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await api("/rooms", { method: "POST", body: JSON.stringify(payload) });
      }
      e.target.reset();
      e.target.dataset.editId = "";
      await loadAll();
    } catch (err) {
      alert("Room save failed: " + err.message);
    }
  });

  $("#guest-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      name: fd.get("name"),
      email: fd.get("email"),
      phone: fd.get("phone"),
    };
    const id = e.target.dataset.editId;
    try {
      if (id) {
        await api(`/guests/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      } else {
        await api("/guests", { method: "POST", body: JSON.stringify(payload) });
      }
      e.target.reset();
      e.target.dataset.editId = "";
      await loadAll();
    } catch (err) {
      alert("Guest save failed: " + err.message);
    }
  });

  $("#booking-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      guestId: fd.get("guestId"),
      roomId: fd.get("roomId"),
      checkIn: fd.get("checkIn"),
      checkOut: fd.get("checkOut"),
    };
    if (!payload.guestId || !payload.roomId) {
      alert("Please select both guest and room.");
      return;
    }
    if (new Date(payload.checkOut) <= new Date(payload.checkIn)) {
      alert("Check-out must be after check-in.");
      return;
    }
    try {
      await api("/bookings", { method: "POST", body: JSON.stringify(payload) });
      e.target.reset();
      await loadAll();
    } catch (err) {
      alert("Booking failed: " + err.message);
    }
  });
}

function wireFilters() {
  $("#room-search").addEventListener("input", (e) => {
    uiState.roomSearch = e.target.value;
    renderRooms();
  });
  $("#room-filter").addEventListener("change", (e) => {
    uiState.roomFilter = e.target.value;
    renderRooms();
  });
  $("#guest-search").addEventListener("input", (e) => {
    uiState.guestSearch = e.target.value;
    renderGuests();
  });
  $("#booking-search").addEventListener("input", (e) => {
    uiState.bookingSearch = e.target.value;
    renderBookings();
  });
  $("#booking-filter").addEventListener("change", (e) => {
    uiState.bookingFilter = e.target.value;
    renderBookings();
  });
}

function wireTableActions() {
  $("#rooms-table").addEventListener("click", async (e) => {
    const action = e.target.dataset.action;
    if (!action) return;
    const row = e.target.closest("tr");
    const id = row.dataset.id;
    if (action === "delete-room") {
      if (!confirm("Delete this room?")) return;
      try {
        await api(`/rooms/${id}`, { method: "DELETE" });
        await loadAll();
      } catch (err) {
        alert("Delete failed: " + err.message);
      }
    } else if (action === "edit-room") {
      const room = rooms.find((r) => r._id === id);
      if (!room) return;
      const form = $("#room-form");
      form.number.value = room.number;
      form.type.value = room.type || "Standard";
      form.rate.value = room.price ?? "";
      form.status.value = room.status || "Available";
      form.dataset.editId = id;
      $(".nav-link[data-target='rooms']").click();
    }
  });

  $("#guests-table").addEventListener("click", async (e) => {
    const action = e.target.dataset.action;
    if (!action) return;
    const row = e.target.closest("tr");
    const id = row.dataset.id;
    if (action === "delete-guest") {
      if (!confirm("Delete this guest?")) return;
      try {
        await api(`/guests/${id}`, { method: "DELETE" });
        await loadAll();
      } catch (err) {
        alert("Delete failed: " + err.message);
      }
    } else if (action === "edit-guest") {
      const g = guests.find((x) => x._id === id);
      if (!g) return;
      const form = $("#guest-form");
      form.name.value = g.name;
      form.email.value = g.email;
      form.phone.value = g.phone;
      form.dataset.editId = id;
      $(".nav-link[data-target='guests']").click();
    }
  });

  $("#bookings-table").addEventListener("click", async (e) => {
    const action = e.target.dataset.action;
    if (!action) return;
    const row = e.target.closest("tr");
    const id = row.dataset.id;
    if (action === "delete-booking") {
      if (!confirm("Delete this booking?")) return;
      try {
        await api(`/bookings/${id}`, { method: "DELETE" });
        await loadAll();
      } catch (err) {
        alert("Delete failed: " + err.message);
      }
    }
  });
}

function initMeta() {
  $("#current-date").textContent = new Date().toLocaleString([], {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  $("#reset-storage").style.display = "none";
}

async function init() {
  initMeta();
  wireNavigation();
  wireForms();
  wireFilters();
  wireTableActions();
  await loadAll();
}

document.addEventListener("DOMContentLoaded", init);


