const STORAGE_KEY = "daylist-tasks-v1";
const MAX_DUE_DATE = "2030-12-31";
const form = document.querySelector("#add-form");
const taskInput = document.querySelector("#task-input");
const taskDateInput = document.querySelector("#task-date");
const taskTimeInput = document.querySelector("#task-time");
const taskCategoryInput = document.querySelector("#task-category");
const taskPriorityInput = document.querySelector("#task-priority");
const taskSearchInput = document.querySelector("#task-search");
const categoryFilterSelect = document.querySelector("#category-filter");
const sortSelect = document.querySelector("#sort-select");
const taskList = document.querySelector("#task-list");
const emptyState = document.querySelector("#empty-state");
const formMessage = document.querySelector("#form-message");
const appMessage = document.querySelector("#app-message");
const clearCompletedButton = document.querySelector("#clear-completed");
const CATEGORY_LABELS = { personal: "Personal", work: "Work", study: "Study" };
const PRIORITY_LABELS = { high: "High", medium: "Medium", low: "Low" };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

let activeFilter = "all";
let editingTaskId = null;

const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
};

const isValidTime = (value) => typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

const isValidTask = (task) => (
  task !== null
  && typeof task === "object"
  && typeof task.id === "string"
  && typeof task.text === "string"
  && task.text.trim().length > 0
  && task.text.length <= 120
  && typeof task.completed === "boolean"
  && Number.isFinite(task.createdAt)
  && (task.dueDate === undefined || task.dueDate === "" || isValidDate(task.dueDate))
  && (task.dueTime === undefined || task.dueTime === "" || isValidTime(task.dueTime))
  && !(task.dueTime && !task.dueDate)
);

const readSavedTasks = () => {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === null) return { tasks: [], warning: "" };

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return { tasks: [], warning: "Saved tasks could not be read. Add a task to start a new list." };
    }

    const tasks = parsed.filter(isValidTask).map((task) => ({
      ...task,
      dueDate: task.dueDate || "",
      dueTime: task.dueTime || "",
      category: Object.hasOwn(CATEGORY_LABELS, task.category) ? task.category : "personal",
      priority: Object.hasOwn(PRIORITY_LABELS, task.priority) ? task.priority : "medium"
    }));
    const warning = tasks.length === parsed.length
      ? ""
      : "Some saved tasks were invalid and could not be restored.";
    return { tasks, warning };
  } catch (error) {
    return { tasks: [], warning: "Saved tasks could not be accessed. Check your browser storage settings." };
  }
};

let appMessageTimeout = null;
const showAppMessage = (message, type, duration) => {
  if (appMessageTimeout !== null) {
    window.clearTimeout(appMessageTimeout);
    appMessageTimeout = null;
  }
  appMessage.textContent = message;
  appMessage.classList.remove("is-visible", "is-error");
  if (!message) return;

  appMessage.classList.add("is-visible");
  if (type === "error") appMessage.classList.add("is-error");
  appMessageTimeout = window.setTimeout(() => {
    appMessage.classList.remove("is-visible");
    appMessage.textContent = "";
    appMessageTimeout = null;
  }, duration);
};

const savedState = readSavedTasks();
let tasks = savedState.tasks;
if (savedState.warning) showAppMessage(savedState.warning, "error", 5000);

const setFormMessage = (message) => {
  formMessage.textContent = message;
};

const saveTasks = () => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    showAppMessage("", "success", 0);
    return true;
  } catch (error) {
    showAppMessage("Your changes could not be saved. Check that browser storage is enabled.", "error", 5000);
    return false;
  }
};

const getVisibleTasks = () => {
  const searchTerm = taskSearchInput.value.trim().toLowerCase();
  const category = categoryFilterSelect.value;
  const visibleTasks = tasks.filter((task) => {
    if (activeFilter === "active" && task.completed) return false;
    if (activeFilter === "completed" && !task.completed) return false;
    if (category !== "all" && task.category !== category) return false;
    if (searchTerm && !task.text.toLowerCase().includes(searchTerm)) return false;
    return true;
  });

  return visibleTasks.sort((first, second) => {
    if (sortSelect.value === "due-date") {
      const firstDue = first.dueDate
        ? new Date(`${first.dueDate}T${first.dueTime || "23:59"}`).getTime()
        : Number.POSITIVE_INFINITY;
      const secondDue = second.dueDate
        ? new Date(`${second.dueDate}T${second.dueTime || "23:59"}`).getTime()
        : Number.POSITIVE_INFINITY;
      return firstDue - secondDue || second.createdAt - first.createdAt;
    }
    if (sortSelect.value === "priority") {
      return PRIORITY_RANK[first.priority] - PRIORITY_RANK[second.priority]
        || second.createdAt - first.createdAt;
    }
    return second.createdAt - first.createdAt;
  });
};

const updateStats = () => {
  const completedCount = tasks.filter((task) => task.completed).length;
  const activeCount = tasks.length - completedCount;
  const progress = tasks.length === 0 ? 0 : Math.round((completedCount / tasks.length) * 100);

  document.querySelector("#completed-count").textContent = String(completedCount);
  document.querySelector("#total-count").textContent = String(tasks.length);
  document.querySelector("#task-count").textContent = `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`;
  document.querySelector("#all-filter-count").textContent = String(tasks.length);
  document.querySelector("#active-filter-count").textContent = String(activeCount);
  document.querySelector("#completed-filter-count").textContent = String(completedCount);
  document.querySelector(".progress-track").setAttribute("aria-valuenow", String(progress));
  document.querySelector("#progress-fill").style.width = `${progress}%`;
  clearCompletedButton.disabled = completedCount === 0;
};

const formatTaskTime = (timestamp) => new Intl.DateTimeFormat("en", {
  hour: "numeric",
  minute: "2-digit"
}).format(new Date(timestamp));

const getLocalDateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDueDate = (task) => {
  if (!task.dueDate) return "";

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  let dateLabel = new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date(`${task.dueDate}T12:00:00`));

  if (task.dueDate === getLocalDateKey(new Date())) dateLabel = "Today";
  else if (task.dueDate === getLocalDateKey(tomorrow)) dateLabel = "Tomorrow";

  if (!task.dueTime) return `Due ${dateLabel}`;
  const [hours, minutes] = task.dueTime.split(":").map(Number);
  const time = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(2000, 0, 1, hours, minutes));
  return `Due ${dateLabel} at ${time}`;
};

const createEditSelect = (name, labelText, options, value) => {
  const label = document.createElement("label");
  label.className = "edit-field";
  const labelTextElement = document.createElement("span");
  labelTextElement.textContent = labelText;
  const select = document.createElement("select");
  select.name = name;
  select.setAttribute("aria-label", `Edit ${labelText.toLowerCase()}`);
  Object.entries(options).forEach(([optionValue, optionLabel]) => {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = optionLabel;
    select.append(option);
  });
  select.value = value;
  label.append(labelTextElement, select);
  return label;
};

const isOverdue = (task) => {
  if (!task.dueDate || task.completed) return false;
  const dueAt = new Date(`${task.dueDate}T${task.dueTime || "23:59:59"}`);
  return dueAt.getTime() < Date.now();
};

const createEditForm = (task) => {
  const formElement = document.createElement("form");
  formElement.className = "edit-form";
  formElement.dataset.taskId = task.id;
  formElement.noValidate = true;

  const textLabel = document.createElement("label");
  textLabel.className = "edit-field";
  const textLabelText = document.createElement("span");
  textLabelText.textContent = "Task";
  const textInput = document.createElement("input");
  textInput.name = "editText";
  textInput.type = "text";
  textInput.maxLength = 120;
  textInput.value = task.text;
  textInput.dataset.editInput = "true";
  textInput.setAttribute("aria-label", "Edit task");
  textLabel.append(textLabelText, textInput);

  const dateLabel = document.createElement("label");
  dateLabel.className = "edit-field";
  const dateLabelText = document.createElement("span");
  dateLabelText.textContent = "Due date";
  const dateInput = document.createElement("input");
  dateInput.name = "editDate";
  dateInput.type = "date";
  dateInput.max = MAX_DUE_DATE;
  dateInput.value = task.dueDate || "";
  dateInput.setAttribute("aria-label", "Edit due date");
  dateLabel.append(dateLabelText, dateInput);

  const timeLabel = document.createElement("label");
  timeLabel.className = "edit-field";
  const timeLabelText = document.createElement("span");
  timeLabelText.textContent = "Time";
  const timeInput = document.createElement("input");
  timeInput.name = "editTime";
  timeInput.type = "time";
  timeInput.value = task.dueTime || "";
  timeInput.setAttribute("aria-label", "Edit due time");
  timeLabel.append(timeLabelText, timeInput);

  const categoryLabel = createEditSelect("editCategory", "Category", CATEGORY_LABELS, task.category);
  const priorityLabel = createEditSelect("editPriority", "Priority", PRIORITY_LABELS, task.priority);

  const message = document.createElement("p");
  message.className = "edit-message";
  message.id = `edit-message-${task.id}`;
  message.setAttribute("aria-live", "polite");
  message.hidden = true;
  textInput.setAttribute("aria-describedby", message.id);

  const actions = document.createElement("div");
  actions.className = "edit-actions";
  const cancelButton = document.createElement("button");
  cancelButton.className = "cancel-button";
  cancelButton.type = "button";
  cancelButton.dataset.action = "cancel-edit";
  cancelButton.textContent = "Cancel";

  const updateButton = document.createElement("button");
  updateButton.className = "update-button";
  updateButton.type = "submit";
  updateButton.textContent = "Update task";
  actions.append(cancelButton, updateButton);

  formElement.append(textLabel, dateLabel, timeLabel, categoryLabel, priorityLabel, message, actions);
  return formElement;
};

const createTaskElement = (task) => {
  const item = document.createElement("li");
  item.className = task.completed ? "task-item is-completed" : "task-item";
  item.dataset.taskId = task.id;

  if (editingTaskId === task.id) {
    item.classList.add("is-editing");
    item.append(createEditForm(task));
    return item;
  }

  const checkboxLabel = document.createElement("label");
  checkboxLabel.className = "task-check";

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.dataset.action = "toggle";
  checkbox.dataset.taskId = task.id;
  checkbox.setAttribute("aria-label", `${task.completed ? "Mark as active" : "Mark as complete"}: ${task.text}`);

  const checkmark = document.createElement("span");
  checkmark.className = "checkmark";
  checkmark.setAttribute("aria-hidden", "true");
  checkmark.textContent = "✓";
  checkboxLabel.append(checkbox, checkmark);

  const text = document.createElement("span");
  text.className = "task-title";
  const name = document.createElement("span");
  name.className = "task-name";
  name.textContent = task.text;

  const time = document.createElement("span");
  time.className = "task-meta";
  time.textContent = `Added ${formatTaskTime(task.createdAt)}`;
  const dueDate = document.createElement("span");
  dueDate.className = isOverdue(task) ? "task-due is-overdue" : "task-due";
  dueDate.textContent = formatDueDate(task);
  dueDate.hidden = !task.dueDate;
  const badges = document.createElement("span");
  badges.className = "task-badges";
  const categoryBadge = document.createElement("span");
  categoryBadge.className = `category-badge category-${task.category}`;
  categoryBadge.textContent = CATEGORY_LABELS[task.category];
  const priorityBadge = document.createElement("span");
  priorityBadge.className = `priority-badge priority-${task.priority}`;
  priorityBadge.textContent = `${PRIORITY_LABELS[task.priority]} priority`;
  badges.append(categoryBadge, priorityBadge);
  text.append(name, time, dueDate, badges);

  const actions = document.createElement("div");
  actions.className = "task-actions";
  const editButton = document.createElement("button");
  editButton.className = "edit-button";
  editButton.type = "button";
  editButton.dataset.action = "edit";
  editButton.dataset.taskId = task.id;
  editButton.setAttribute("aria-label", `Edit task: ${task.text}`);
  editButton.textContent = "Edit";

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  deleteButton.dataset.taskId = task.id;
  deleteButton.setAttribute("aria-label", `Delete task: ${task.text}`);
  deleteButton.textContent = "×";

  actions.append(editButton, deleteButton);
  item.append(checkboxLabel, text, actions);
  return item;
};

const renderTasks = () => {
  const visibleTasks = getVisibleTasks();
  taskList.replaceChildren(...visibleTasks.map(createTaskElement));
  emptyState.hidden = visibleTasks.length > 0;

  if (visibleTasks.length > 0) return;
  const title = emptyState.querySelector(".empty-title");
  const copy = emptyState.querySelector(".empty-copy");

  if (taskSearchInput.value.trim() || categoryFilterSelect.value !== "all") {
    title.textContent = "No matching tasks.";
    copy.textContent = "Try another search or category.";
  } else if (tasks.length === 0) {
    title.textContent = "Your list is clear.";
    copy.textContent = "Add a task above and make today count.";
  } else if (activeFilter === "active") {
    title.textContent = "All caught up.";
    copy.textContent = "There are no active tasks right now.";
  } else if (activeFilter === "completed") {
    title.textContent = "Nothing completed yet.";
    copy.textContent = "Finished tasks will show up here.";
  }
};

const render = () => {
  renderTasks();
  updateStats();
};

const announceChange = (message) => {
  if (saveTasks()) showAppMessage(message, "success", 2600);
};

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = taskInput.value.trim();
  const dueDate = taskDateInput.value;
  const dueTime = taskTimeInput.value;

  if (!text) {
    taskInput.setAttribute("aria-invalid", "true");
    setFormMessage("Type a task before adding it.");
    taskInput.focus();
    return;
  }
  if (text.length > 120) {
    taskInput.setAttribute("aria-invalid", "true");
    setFormMessage("Keep tasks under 120 characters.");
    taskInput.focus();
    return;
  }
  if (dueDate && dueDate > MAX_DUE_DATE) {
    taskDateInput.setAttribute("aria-invalid", "true");
    setFormMessage("Choose a due date on or before December 31, 2030.");
    taskDateInput.focus();
    return;
  }
  if (dueTime && !dueDate) {
    taskDateInput.setAttribute("aria-invalid", "true");
    setFormMessage("Choose a due date when adding a time.");
    taskDateInput.focus();
    return;
  }

  taskInput.removeAttribute("aria-invalid");
  taskDateInput.removeAttribute("aria-invalid");
  setFormMessage("");
  tasks.push({
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`,
    text,
    completed: false,
    createdAt: Date.now(),
    dueDate,
    dueTime,
    category: taskCategoryInput.value,
    priority: taskPriorityInput.value
  });
  taskInput.value = "";
  taskDateInput.value = "";
  taskTimeInput.value = "";
  taskSearchInput.value = "";
  categoryFilterSelect.value = "all";
  editingTaskId = null;
  activeFilter = "all";
  document.querySelectorAll(".filter-button").forEach((button) => {
    const isActive = button.dataset.filter === activeFilter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  render();
  announceChange("Task added!");
});

taskInput.addEventListener("input", () => {
  taskInput.removeAttribute("aria-invalid");
  setFormMessage("");
});

taskDateInput.addEventListener("input", () => {
  taskDateInput.removeAttribute("aria-invalid");
  setFormMessage("");
});

taskTimeInput.addEventListener("input", () => {
  taskTimeInput.removeAttribute("aria-invalid");
  setFormMessage("");
});

document.querySelectorAll(".filter-button").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    editingTaskId = null;
    document.querySelectorAll(".filter-button").forEach((filterButton) => {
      const isActive = filterButton === button;
      filterButton.classList.toggle("is-active", isActive);
      filterButton.setAttribute("aria-pressed", String(isActive));
    });
    renderTasks();
  });
});

taskSearchInput.addEventListener("input", renderTasks);
categoryFilterSelect.addEventListener("change", renderTasks);
sortSelect.addEventListener("change", renderTasks);

taskList.addEventListener("submit", (event) => {
  const editForm = event.target.closest(".edit-form");
  if (!editForm) return;
  event.preventDefault();

  const task = tasks.find((item) => item.id === editForm.dataset.taskId);
  if (!task) return;

  const textInput = editForm.elements.namedItem("editText");
  const dateInput = editForm.elements.namedItem("editDate");
  const timeInput = editForm.elements.namedItem("editTime");
  const categoryInput = editForm.elements.namedItem("editCategory");
  const priorityInput = editForm.elements.namedItem("editPriority");
  const message = editForm.querySelector(".edit-message");
  const text = textInput.value.trim();

  if (!text) {
    textInput.setAttribute("aria-invalid", "true");
    message.textContent = "A task name is required.";
    message.hidden = false;
    textInput.focus();
    return;
  }
  if (dateInput.value && dateInput.value > MAX_DUE_DATE) {
    dateInput.setAttribute("aria-invalid", "true");
    message.textContent = "Choose a due date on or before December 31, 2030.";
    message.hidden = false;
    dateInput.focus();
    return;
  }
  if (timeInput.value && !dateInput.value) {
    dateInput.setAttribute("aria-invalid", "true");
    message.textContent = "Choose a due date when adding a time.";
    message.hidden = false;
    dateInput.focus();
    return;
  }

  task.text = text;
  task.dueDate = dateInput.value;
  task.dueTime = timeInput.value;
  task.category = categoryInput.value;
  task.priority = priorityInput.value;
  const taskId = task.id;
  editingTaskId = null;
  render();
  const editButtonToFocus = Array.from(taskList.querySelectorAll(".edit-button"))
    .find((button) => button.dataset.taskId === taskId);
  if (editButtonToFocus) editButtonToFocus.focus();
  announceChange("Task updated.");
});

taskList.addEventListener("input", (event) => {
  const editForm = event.target.closest(".edit-form");
  if (!editForm) return;
  event.target.removeAttribute("aria-invalid");
  const message = editForm.querySelector(".edit-message");
  message.textContent = "";
  message.hidden = true;
});

taskList.addEventListener("change", (event) => {
  const checkbox = event.target.closest('input[data-action="toggle"]');
  if (!checkbox) return;

  const task = tasks.find((item) => item.id === checkbox.dataset.taskId);
  if (!task) return;

  task.completed = checkbox.checked;
  const item = checkbox.closest(".task-item");
  item.classList.toggle("is-completed", task.completed);
  checkbox.setAttribute("aria-label", `${task.completed ? "Mark as active" : "Mark as complete"}: ${task.text}`);

  if (
    (activeFilter === "active" && task.completed)
    || (activeFilter === "completed" && !task.completed)
  ) {
    item.remove();
    renderTasks();
    document.querySelector(`.filter-button[data-filter="${activeFilter}"]`).focus();
  }
  updateStats();
  announceChange(task.completed ? "Task marked complete." : "Task marked active.");
});

taskList.addEventListener("click", (event) => {
  const editButton = event.target.closest('button[data-action="edit"]');
  if (editButton) {
    editingTaskId = editButton.dataset.taskId;
    renderTasks();
    const editInput = taskList.querySelector("[data-edit-input]");
    if (editInput) editInput.focus();
    return;
  }

  const cancelButton = event.target.closest('button[data-action="cancel-edit"]');
  if (cancelButton) {
    const taskId = cancelButton.closest(".edit-form").dataset.taskId;
    editingTaskId = null;
    renderTasks();
    const editButtonToFocus = Array.from(taskList.querySelectorAll(".edit-button"))
      .find((button) => button.dataset.taskId === taskId);
    if (editButtonToFocus) editButtonToFocus.focus();
    return;
  }

  const deleteButton = event.target.closest('button[data-action="delete"]');
  if (!deleteButton) return;

  const taskItem = deleteButton.closest(".task-item");
  const taskIndex = Array.from(taskList.children).indexOf(taskItem);
  tasks = tasks.filter((task) => task.id !== deleteButton.dataset.taskId);
  render();
  const nextTask = taskList.children[Math.min(taskIndex, taskList.children.length - 1)];
  if (nextTask) nextTask.querySelector('input[data-action="toggle"]').focus();
  else taskInput.focus();
  announceChange("Task deleted.");
});

clearCompletedButton.addEventListener("click", () => {
  const completedCount = tasks.filter((task) => task.completed).length;
  if (completedCount === 0) return;

  tasks = tasks.filter((task) => !task.completed);
  editingTaskId = null;
  render();
  document.querySelector('.filter-button[data-filter="all"]').focus();
  announceChange(`${completedCount} completed ${completedCount === 1 ? "task" : "tasks"} cleared.`);
});

document.querySelector("#today-label").textContent = new Intl.DateTimeFormat("en", {
  weekday: "long",
  month: "long",
  day: "numeric"
}).format(new Date());

render();
