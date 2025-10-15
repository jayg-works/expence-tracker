(function () {
const storageKey = 'expenseTracker.items.bst';

const form = document.getElementById('expenseForm');
const amountInput = document.getElementById('amount');
const categorySelect = document.getElementById('category');
const dateInput = document.getElementById('date');
const noteInput = document.getElementById('note');
const tbody = document.getElementById('expensesTbody');
const totalAmountEl = document.getElementById('totalAmount');
const searchInput = document.getElementById('search');
const clearAllBtn = document.getElementById('clearAll');

// Binary Search Tree, ordered by amount then id for stability
class BstNode {
  /** @param {{id:string, amount:number, category:string, date:string, note:string}} value */
  constructor(value) {
    this.value = value;
    this.left = null;
    this.right = null;
  }
}

class ExpenseBST {
  constructor() {
    this.root = null;
  }

  /** @param {{id:string, amount:number}} a @param {{id:string, amount:number}} b */
  static compare(a, b) {
    if (a.amount !== b.amount) return a.amount - b.amount;
    return a.id.localeCompare(b.id);
  }

  /** @param {{id:string, amount:number, category:string, date:string, note:string}} item */
  insert(item) {
    const node = new BstNode(item);
    if (!this.root) { this.root = node; return; }
    let cur = this.root;
    // iterative insert
    while (true) {
      if (ExpenseBST.compare(item, cur.value) < 0) {
        if (cur.left) { cur = cur.left; } else { cur.left = node; return; }
      } else {
        if (cur.right) { cur = cur.right; } else { cur.right = node; return; }
      }
    }
  }

  /** @param {string} id */
  removeById(id) {
    this.root = this._removeNode(this.root, id);
  }

  _removeNode(node, id) {
    if (!node) return null;
    if (node.value.id === id) {
      // node with one or zero child
      if (!node.left) return node.right;
      if (!node.right) return node.left;
      // two children: replace with inorder successor
      const minRight = this._minNode(node.right);
      node.value = minRight.value;
      node.right = this._removeNode(node.right, minRight.value.id);
      return node;
    }
    // navigate by compare using a temporary with amount from search id
    // We don't know amount for the given id; traverse both sides to find and delete
    node.left = this._removeNode(node.left, id);
    node.right = this._removeNode(node.right, id);
    return node;
  }

  _minNode(node) {
    let cur = node;
    while (cur && cur.left) cur = cur.left;
    return cur;
  }

  /** @param {(item:any)=>void} visit */
  inorder(visit) {
    const stack = [];
    let cur = this.root;
    while (cur || stack.length) {
      while (cur) { stack.push(cur); cur = cur.left; }
      cur = stack.pop();
      visit(cur.value);
      cur = cur.right;
    }
  }

  toArray() {
    const arr = [];
    this.inorder((v) => arr.push(v));
    return arr;
  }

  clear() { this.root = null; }

  isEmpty() { return this.root === null; }
}

/** @type {ExpenseBST} */
let bst = new ExpenseBST();
let filteredQuery = '';

init();

function init() {
  // Default date to today
  const today = new Date();
  dateInput.value = today.toISOString().slice(0, 10);

  bst = readFromStorage();
  bindEvents();
  render();
}

function bindEvents() {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const newItem = buildItemFromInputs();
    if (!newItem) return;
    bst.insert(newItem);
    persist();
    render();
    form.reset();
    // preserve today's date after reset
    dateInput.value = new Date().toISOString().slice(0, 10);
    amountInput.focus();
  });

  tbody.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const btn = target.closest('[data-action]');
    if (!btn) return;
    const id = btn.getAttribute('data-id');
    const action = btn.getAttribute('data-action');
    if (!id || !action) return;

    if (action === 'delete') {
      bst.removeById(id);
      persist();
      render();
    }
  });

  searchInput.addEventListener('input', () => {
    filteredQuery = searchInput.value.trim().toLowerCase();
    render();
  });

  clearAllBtn.addEventListener('click', () => {
    if (bst.isEmpty()) return;
    const confirmed = confirm('Clear all expenses? This cannot be undone.');
    if (!confirmed) return;
    bst.clear();
    persist();
    render();
  });
}

function buildItemFromInputs() {
  const amount = parseFloat(amountInput.value);
  const category = (categorySelect.value || '').trim();
  const date = dateInput.value;
  const note = (noteInput.value || '').trim();

  if (!isFinite(amount) || amount <= 0) {
    alert('Please enter a valid amount greater than 0.');
    amountInput.focus();
    return null;
  }
  if (!category) {
    alert('Please choose a category.');
    categorySelect.focus();
    return null;
  }
  if (!date) {
    alert('Please pick a date.');
    dateInput.focus();
    return null;
  }

  return {
    id: generateId(),
    amount: round2(amount),
    category,
    date,
    note,
  };
}

function render() {
  const all = [];
  bst.inorder((it) => {
    if (!filteredQuery) { all.push(it); return; }
    const q = filteredQuery;
    if (it.category.toLowerCase().includes(q) || (it.note || '').toLowerCase().includes(q)) {
      all.push(it);
    }
  });

  const rows = all.map(renderRow).join('');
  tbody.innerHTML = rows || `<tr><td colspan="5" style="text-align:center;color:#8a93ab;padding:16px;">No expenses yet</td></tr>`;

  let total = 0;
  bst.inorder((it) => { total += it.amount; });
  totalAmountEl.textContent = `Total: ${formatCurrency(total)}`;
}

function renderRow(it) {
  return `
    <tr>
      <td data-label="Date">${escapeHtml(formatDate(it.date))}</td>
      <td data-label="Category">${escapeHtml(it.category)}</td>
      <td class="num" data-label="Amount">${formatCurrency(it.amount)}</td>
      <td data-label="Note">${escapeHtml(it.note || '')}</td>
      <td data-label="Actions">
        <div class="row-actions">
          <button class="icon-btn delete" data-action="delete" data-id="${it.id}">Delete</button>
        </div>
      </td>
    </tr>
  `;
}

function persist() {
  try {
    const arr = bst.toArray();
    localStorage.setItem(storageKey, JSON.stringify(arr));
  } catch { /* ignore quota errors */ }
}

function readFromStorage() {
  const tree = new ExpenseBST();
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return tree;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return tree;
    parsed.forEach((it) => {
      const item = {
        id: String(it.id || generateId()),
        amount: round2(Number(it.amount) || 0),
        category: String(it.category || ''),
        date: String(it.date || ''),
        note: String(it.note || ''),
      };
      if (isFinite(item.amount) && item.amount > 0 && item.category && item.date) tree.insert(item);
    });
    return tree;
  } catch {
    return tree;
  }
}

function formatCurrency(v) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: detectCurrency(), maximumFractionDigits: 2 }).format(v);
}

function detectCurrency() {
  // Fallback to USD if not resolvable
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
    const currencyByLocale = {
      'en-US': 'USD',
      'en-GB': 'GBP',
      'en-CA': 'CAD',
      'en-AU': 'AUD',
      'en-IN': 'INR',
    };
    return currencyByLocale[loc] || 'USD';
  } catch {
    return 'USD';
  }
}

function generateId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function round2(n) { return Math.round(n * 100) / 100; }

function formatDate(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString();
  } catch {
    return iso;
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
})();


