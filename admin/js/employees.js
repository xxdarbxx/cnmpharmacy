import { supabase, requireSession, signOut } from '/shared/supabase-client.js';

async function init() {
  const session = await requireSession();
  if (!session) return;
  const { profile } = session;

  if (profile.role !== 'owner') {
    window.location.href = '/admin/dashboard.html';
    return;
  }

  document.getElementById('userName').textContent = profile.full_name;
  document.getElementById('userRole').textContent = profile.role;
  document.getElementById('userInitials').textContent = profile.full_name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  document.getElementById('logoutBtn').addEventListener('click', () => signOut());
  document.getElementById('addEmployeeBtn').addEventListener('click', openModal);
  document.getElementById('closeModalBtn').addEventListener('click', closeModal);
  document.getElementById('employeeModal').addEventListener('click', (e) => {
    if (e.target.id === 'employeeModal') closeModal();
  });
  document.getElementById('employeeForm').addEventListener('submit', saveEmployee);

  await loadEmployees();
}

async function loadEmployees() {
  const tbody = document.getElementById('employeesBody');
  const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--red); padding:24px;">Failed to load: ${error.message}</td></tr>`;
    return;
  }

  if (data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--ink-soft); padding:24px;">No staff linked yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = data
    .map(
      (p) => `<tr>
        <td style="font-weight:600;">${p.full_name}</td>
        <td><span class="badge ${p.role === 'owner' ? 'badge--teal' : 'badge--green'}">${p.role}</span></td>
        <td>${new Date(p.created_at).toLocaleDateString('en-PH')}</td>
        <td style="text-align:right;">
          <button class="btn btn--danger btn--sm" data-remove="${p.id}">Remove Access</button>
        </td>
      </tr>`
    )
    .join('');

  tbody.querySelectorAll('[data-remove]').forEach((btn) =>
    btn.addEventListener('click', () => removeEmployee(btn.dataset.remove))
  );
}

function openModal() {
  document.getElementById('employeeForm').reset();
  document.getElementById('employeeError').classList.remove('show');
  document.getElementById('employeeModal').classList.add('open');
}

function closeModal() {
  document.getElementById('employeeModal').classList.remove('open');
}

async function saveEmployee(e) {
  e.preventDefault();
  const errorBox = document.getElementById('employeeError');
  errorBox.classList.remove('show');

  const payload = {
    id: document.getElementById('userId').value.trim(),
    full_name: document.getElementById('fullName').value.trim(),
    role: document.getElementById('role').value,
  };

  const saveBtn = document.getElementById('saveEmployeeBtn');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  const { error } = await supabase.from('profiles').upsert(payload);

  saveBtn.disabled = false;
  saveBtn.textContent = 'Save';

  if (error) {
    errorBox.textContent = `Could not link account: ${error.message}. Make sure the User UID exists in Supabase Auth.`;
    errorBox.classList.add('show');
    return;
  }

  closeModal();
  await loadEmployees();
}

async function removeEmployee(id) {
  if (!confirm('Remove this staff member\'s access? They will no longer be able to log in.')) return;
  const { error } = await supabase.from('profiles').delete().eq('id', id);
  if (error) {
    alert(`Could not remove access: ${error.message}`);
    return;
  }
  await loadEmployees();
}

init();
