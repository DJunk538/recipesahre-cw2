// ---------- 1. SETTINGS: read from config.js (kept out of GitHub) ----------
// config.js defines window.RS_CONFIG. See config.example.js for the shape.
const CFG = window.RS_CONFIG || {};
const BLOB_ACCOUNT = CFG.BLOB_ACCOUNT || "";
const IUPS = CFG.IUPS || "";   // POST   /rest/v1/recipes
const RAI  = CFG.RAI  || "";   // GET    /rest/v1/recipes
const RIPS = CFG.RIPS || "";   // GET    /rest/v1/recipes/%7Bid%7D
const UIPS = CFG.UIPS || "";   // PUT    /rest/v1/recipes/%7Bid%7D
const DIPS = CFG.DIPS || "";   // DELETE /rest/v1/recipes/%7Bid%7D
const UPDATE_METHOD = CFG.UPDATE_METHOD || "PUT";
const DELETE_METHOD = CFG.DELETE_METHOD || "DELETE";

// ---------- 2. HELPERS ----------
let allRecipes = [];

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function withId(url, id) {
  return url.replace("%7Bid%7D", encodeURIComponent(id)).replace("{id}", encodeURIComponent(id));
}

function photoUrl(r) {
  if (r.filePath) return BLOB_ACCOUNT + r.filePath;
  return r.fileLocator || "";
}

function safeLink(url) {
  return /^https?:\/\//i.test(url || "") ? url : "";
}

function showMessage($el, text, ok) {
  $el.html('<span class="' + (ok ? "msg-ok" : "msg-err") + '">' + escapeHtml(text) + "</span>");
}

// ---------- 3. READ: list and show recipes ----------
function loadRecipes() {
  $("#RecipeList").html('<div class="col-12"><div class="spinner-border" role="status"></div></div>');
  $.ajax({ url: RAI, type: "GET", dataType: "json" })
    .done(function (data) {
      allRecipes = Array.isArray(data) ? data : (data.Documents || data.value || []);
      renderRecipes();
    })
    .fail(function (xhr, status, err) {
      console.error("List failed:", status, err, xhr && xhr.responseText);
      $("#RecipeList").html('<div class="col-12 msg-err">Could not load recipes. See the browser console.</div>');
    });
}

function renderRecipes() {
  const filter = $("#filterCategory").val();
  const list = allRecipes
    .filter(r => !filter || r.category === filter)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  if (!list.length) {
    $("#RecipeList").html('<div class="col-12 text-muted">No recipes yet.</div>');
    return;
  }
  const html = list.map(function (r) {
    const link = safeLink(r.videoUrl);
    return `
    <div class="col-md-6">
      <div class="card recipe-card">
        <img src="${escapeHtml(photoUrl(r))}" alt="${escapeHtml(r.title)}"
             onerror="this.style.display='none'">
        <div class="card-body">
          <span class="badge recipe-badge mb-2">${escapeHtml(r.category)}</span>
          <h3 class="h6">${escapeHtml(r.title)}</h3>
          <div class="text-muted small mb-2">by ${escapeHtml(r.userName)}</div>
          <button class="btn btn-sm btn-outline-primary btn-view" data-id="${escapeHtml(r.id)}">View recipe</button>
          <button class="btn btn-sm btn-outline-secondary btn-edit" data-id="${escapeHtml(r.id)}">Edit</button>
          <button class="btn btn-sm btn-outline-danger btn-delete" data-id="${escapeHtml(r.id)}">Delete</button>
          <div class="recipe-detail mt-3" id="detail-${escapeHtml(r.id)}" hidden>
            <strong>Ingredients</strong>\n${escapeHtml(r.ingredients)}\n\n<strong>Steps</strong>\n${escapeHtml(r.steps)}
            ${link ? `\n\n<a href="${escapeHtml(link)}" target="_blank" rel="noopener">Watch the video</a>` : ""}
          </div>
        </div>
      </div>
    </div>`;
  }).join("");
  $("#RecipeList").html(html);
}

function findRecipe(id) {
  return allRecipes.find(r => r.id === id);
}

// ---------- 4. READ ONE: show one recipe using the RIPS endpoint ----------
function viewRecipe(id) {
  const $detail = document.getElementById("detail-" + id);
  if (!$detail.hidden) { $detail.hidden = true; return; }
  $.ajax({ url: withId(RIPS, id), type: "GET", dataType: "json" })
    .done(function (r) {
      $detail.innerHTML =
        "<strong>Ingredients</strong>\n" + escapeHtml(r.ingredients) +
        "\n\n<strong>Steps</strong>\n" + escapeHtml(r.steps) +
        (safeLink(r.videoUrl) ? '\n\n<a href="' + escapeHtml(r.videoUrl) + '" target="_blank" rel="noopener">Watch the video</a>' : "");
      $detail.hidden = false;
    })
    .fail(function (xhr, status, err) {
      console.error("Get one failed:", status, err, xhr && xhr.responseText);
      $detail.textContent = "Could not load this recipe.";
      $detail.hidden = false;
    });
}

// ---------- 5. CREATE: upload a recipe with its photo (IUPS) ----------
function addRecipe(e) {
  e.preventDefault();
  const form = document.getElementById("addForm");
  const file = document.getElementById("File").files[0];
  if (!file) { showMessage($("#addStatus"), "Choose a photo first.", false); return; }
  const fd = new FormData(form);              // File, userName, title, category, ingredients, steps, videoUrl
  fd.append("FileName", file.name);
  fd.append("userID", "1");                   // simple fixed user id for CW2
  showMessage($("#addStatus"), "Uploading...", true);
  $("#subNewForm").prop("disabled", true);
  $.ajax({ url: IUPS, type: "POST", data: fd, processData: false, contentType: false })
    .done(function () {
      form.reset();
      showMessage($("#addStatus"), "Recipe shared.", true);
      loadRecipes();
    })
    .fail(function (xhr, status, err) {
      console.error("Create failed:", status, err, xhr && xhr.responseText);
      showMessage($("#addStatus"), "Upload failed. See the browser console.", false);
    })
    .always(function () { $("#subNewForm").prop("disabled", false); });
}

// ---------- 6. UPDATE: edit a recipe's text (UIPS) ----------
function openEdit(id) {
  const r = findRecipe(id);
  if (!r) return;
  $("#editId").val(r.id);
  $("#editTitle").val(r.title);
  $("#editCategory").val(r.category);
  $("#editIngredients").val(r.ingredients);
  $("#editSteps").val(r.steps);
  $("#editVideoUrl").val(r.videoUrl);
  $("#editStatus").empty();
  bootstrap.Modal.getOrCreateInstance(document.getElementById("editModal")).show();
}

function saveEdit() {
  const id = $("#editId").val();
  const r = findRecipe(id);
  if (!r) return;
  // Send the whole record back with the edited fields (the photo fields stay as they were)
  const updated = Object.assign({}, r, {
    title: $("#editTitle").val(),
    category: $("#editCategory").val(),
    ingredients: $("#editIngredients").val(),
    steps: $("#editSteps").val(),
    videoUrl: $("#editVideoUrl").val()
  });
  $.ajax({
    url: withId(UIPS, id), type: UPDATE_METHOD,
    contentType: "application/json", data: JSON.stringify(updated), dataType: "json"
  })
    .done(function () {
      document.activeElement.blur(); // move focus off the Save button before the modal hides
      bootstrap.Modal.getInstance(document.getElementById("editModal")).hide();
      loadRecipes();
    })
    .fail(function (xhr, status, err) {
      console.error("Update failed:", status, err, xhr && xhr.responseText);
      showMessage($("#editStatus"), "Update failed. See the browser console.", false);
    });
}

// ---------- 7. DELETE: remove a recipe (DIPS) ----------
function deleteRecipe(id) {
  const r = findRecipe(id);
  if (!r || !confirm('Delete "' + r.title + '"?')) return;
  $.ajax({ url: withId(DIPS, id), type: DELETE_METHOD })
    .done(function () { loadRecipes(); })
    .fail(function (xhr, status, err) {
      console.error("Delete failed:", status, err, xhr && xhr.responseText);
      alert("Delete failed. See the browser console.");
    });
}

// ---------- 8. WIRE UP THE PAGE ----------
$(document).ready(function () {
  $("#addForm").on("submit", addRecipe);
  $("#retRecipes").on("click", loadRecipes);
  $("#filterCategory").on("change", renderRecipes);
  $("#saveEdit").on("click", saveEdit);
  $("#RecipeList").on("click", ".btn-view", function () { viewRecipe($(this).data("id")); });
  $("#RecipeList").on("click", ".btn-edit", function () { openEdit($(this).data("id")); });
  $("#RecipeList").on("click", ".btn-delete", function () { deleteRecipe($(this).data("id")); });
  loadRecipes();
});
