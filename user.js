const API = (function(){
  const stored = localStorage.getItem('odds96_api_url');
  if (stored) return stored + '/api';
  if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
    return 'https://your-app-name.onrender.com/api';
  }
  return 'http://localhost:3000/api';
})();
let isVerified = false;
let requests = JSON.parse(localStorage.getItem('odds96_requests')) || [];
let uploadedImage = null;

function generateUserId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let id = '';
    for (let i = 0; i < 8; i++) {
        id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return 'ODDS-' + id;
}

function getUserId() {
    let uid = localStorage.getItem('odds96_user_id');
    if (!uid) {
        uid = generateUserId();
        localStorage.setItem('odds96_user_id', uid);
    }
    return uid;
}

document.addEventListener('DOMContentLoaded', () => {
    initLogin();
    checkAutoLogin();
    initRequestForm();
});

function initLogin() {
    const loginForm = document.getElementById('loginForm');
    const loginBtn = document.getElementById('loginBtn');

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const loginId = document.getElementById('loginId').value.trim();
        const password = document.getElementById('loginPassword').value;

        if (!loginId) return showToast('Please enter mobile or email', 'error');
        if (!password || password.length < 4) return showToast('Please enter valid password', 'error');

        loginBtn.innerHTML = '<span class="verify-animation"><span class="spinner"></span> Verifying...</span>';
        loginBtn.disabled = true;

        try {
            const res = await fetch(API + '/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ loginId, password })
            });
            const data = await res.json();

            if (!data.success) {
                showToast(data.error || 'Login failed', 'error');
                loginBtn.innerHTML = '<span>Login</span>';
                loginBtn.disabled = false;
                return;
            }

            isVerified = true;
            localStorage.setItem('odds96_user_id', data.oddsUserId);
            saveUserSession(loginId, data.oddsUserId);
            document.getElementById('loginPopup').classList.add('hidden');
            document.getElementById('welcomeName').textContent = loginId;
            showToast('Login successful!');
        } catch (err) {
            showToast('Server connection failed. Is the server running?', 'error');
        }

        loginBtn.innerHTML = '<span>Login</span>';
        loginBtn.disabled = false;
    });
}

function initRequestForm() {
    const requestForm = document.getElementById('requestForm');
    if (!requestForm) return;

    requestForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!isVerified) return showToast('Please login first', 'error');

        const type = document.getElementById('requestType').value;
        const amount = document.getElementById('requestAmount').value;
        const utr = document.getElementById('requestUtr').value;
        const gameId = document.getElementById('requestGameId').value;
        const description = document.getElementById('requestDescription').value;
        const oddsUserId = getUserId();
        const session = JSON.parse(localStorage.getItem('odds96_user_session') || '{}');
        const loginId = session.loginId || 'Unknown';

        if (!amount) return showToast('Please enter amount', 'error');
        if (!gameId) return showToast('Please enter Game ID', 'error');

        try {
            const res = await fetch(API + '/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    type, amount,
                    utr: utr || 'N/A',
                    gameId,
                    description: description || 'N/A',
                    imageData: uploadedImage || null,
                    oddsUserId,
                    loginId
                })
            });
            const data = await res.json();

            if (!data.success) {
                showToast(data.error || 'Failed to submit request', 'error');
                return;
            }

            if (uploadedImage) {
                try { sessionStorage.setItem('img_' + data.request.request_uid, uploadedImage); } catch (err) {}
            }

            const req = data.request;
            requests.unshift({
                id: req.request_uid,
                type: req.type,
                amount: req.amount,
                utr: req.utr,
                gameid: req.game_id,
                description: req.description,
                status: req.status,
                timestamp: req.timestamp
            });
            localStorage.setItem('odds96_requests', JSON.stringify(requests));
            showToast('Request submitted successfully!');
            closeModal();
            document.getElementById('requestForm').reset();
            document.getElementById('fileName').textContent = '';
            uploadedImage = null;
        } catch (err) {
            showToast('Server connection failed. Is the server running?', 'error');
        }
    });
}

function saveUserSession(loginId, oddsUserId) {
    const session = { loginId, oddsUserId, loginTime: new Date().toISOString() };
    localStorage.setItem('odds96_user_session', JSON.stringify(session));
    fetch(API + '/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oddsUserId, loginId })
    }).catch(() => {});
}

function checkAutoLogin() {
    const data = localStorage.getItem('odds96_user_session');
    if (!data) return;

    try {
        const session = JSON.parse(data);
        const hoursDiff = (new Date() - new Date(session.loginTime)) / (1000 * 60 * 60);
        if (hoursDiff > 720) {
            localStorage.removeItem('odds96_user_session');
            return;
        }
        isVerified = true;
        localStorage.setItem('odds96_user_id', session.oddsUserId);
        document.getElementById('loginPopup').classList.add('hidden');
        document.getElementById('welcomeName').textContent = session.loginId;
    } catch (e) {
        localStorage.removeItem('odds96_user_session');
    }
}

function logout() {
    const session = JSON.parse(localStorage.getItem('odds96_user_session') || '{}');
    const oddsUserId = session.oddsUserId || getUserId();
    fetch(API + '/session/' + oddsUserId, { method: 'DELETE' }).catch(() => {});
    localStorage.removeItem('odds96_user_session');
    isVerified = false;
    document.getElementById('loginPopup').classList.remove('hidden');
    document.getElementById('welcomeName').textContent = 'User';
    showPage('home');
    showToast('Logged out successfully');
}

function showPage(page) {
    if (!isVerified) return showToast('Please login first', 'error');

    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    const pageMap = { home: 'homePage', requests: 'requestsPage', profile: 'profilePage', mailbox: 'mailboxPage', settings: 'settingsPage' };
    const pageId = pageMap[page] || 'homePage';
    const targetPage = document.getElementById(pageId);
    if (targetPage) targetPage.classList.add('active');

    const navBtns = document.querySelectorAll('.nav-item');
    const idx = ['home', 'requests', 'profile', 'mailbox'].indexOf(page);
    if (idx >= 0 && navBtns[idx]) navBtns[idx].classList.add('active');

    if (page === 'requests') loadRequests();
    if (page === 'profile') loadProfile();
}

async function loadRequests() {
    const oddsUserId = getUserId();
    const container = document.getElementById('requestList');

    try {
        const res = await fetch(API + '/requests/' + oddsUserId);
        const data = await res.json();
        if (data.success) {
            requests = data.requests.map(r => ({
                id: r.request_uid,
                type: r.type,
                amount: r.amount,
                utr: r.utr,
                gameid: r.game_id,
                description: r.description,
                status: r.status,
                timestamp: r.timestamp
            }));
            localStorage.setItem('odds96_requests', JSON.stringify(requests));
        }
    } catch (err) {
        // Fallback to localStorage
    }
    renderRequests(container);
}

function renderRequests(container) {
    if (!requests.length) {
        container.innerHTML = '<div class="empty-state"><i class="fas fa-inbox"></i><h3>No Requests Yet</h3><p>Your submitted requests will appear here</p></div>';
        return;
    }
    container.innerHTML = requests.map(r => {
        const typeBadge = 'request-type-badge ' + r.type;
        const statusBadge = 'status-badge ' + r.status;
        const typeLabel = { deposit: 'Deposit', withdrawal: 'Withdrawal', other: 'Other' }[r.type] || r.type;
        return '<div class="request-item">' +
            '<div class="request-top">' +
                '<span class="' + typeBadge + '">' + typeLabel + '</span>' +
                '<span class="' + statusBadge + '">' + r.status.charAt(0).toUpperCase() + r.status.slice(1) + '</span>' +
            '</div>' +
            '<div class="request-details">' +
                '<div class="request-detail"><label>Amount</label><span>₹ ' + r.amount + '</span></div>' +
                '<div class="request-detail"><label>Game ID</label><span>' + r.gameid + '</span></div>' +
                (r.utr && r.utr !== 'N/A' ? '<div class="request-detail"><label>UTR</label><span>' + r.utr + '</span></div>' : '') +
                '<div class="request-detail"><label>Date</label><span>' + r.timestamp + '</span></div>' +
            '</div>' +
        '</div>';
    }).join('');
}

function loadProfile() {
    const oddsUserId = localStorage.getItem('odds96_user_id');
    if (oddsUserId) {
        document.getElementById('profileUserId').textContent = oddsUserId;
    }
    const session = JSON.parse(localStorage.getItem('odds96_user_session') || '{}');
    if (session.loginId) {
        document.getElementById('profileName').textContent = session.loginId;
        document.getElementById('welcomeName').textContent = session.loginId;
    }
}

function showToast(message, type) {
    type = type || 'success';
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toastMessage');
    const icon = toast.querySelector('i');

    icon.className = type === 'success' ? 'fas fa-check-circle' : 'fas fa-exclamation-circle';
    toast.className = 'toast ' + type;
    toastMessage.textContent = message;

    toast.offsetHeight;
    toast.classList.add('show');

    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 2500);
}

function showRequestForm(type) {
    if (!isVerified) return showToast('Please login first', 'error');
    document.getElementById('requestModal').style.display = 'flex';
    document.getElementById('requestType').value = type || 'deposit';
    const titles = { deposit: 'Deposit Issue', withdrawal: 'Withdrawal Issue', other: 'Other Issue' };
    document.getElementById('modalTitle').textContent = titles[type] || 'New Request';
    document.getElementById('utrField').style.display = type === 'other' ? 'none' : 'block';
    document.getElementById('descriptionField').style.display = type === 'other' ? 'block' : 'none';
}

function closeModal() {
    document.getElementById('requestModal').style.display = 'none';
}

function handleFileSelect(input) {
    const file = input.files[0];
    if (!file) return;
    document.getElementById('fileName').textContent = file.name;
    const reader = new FileReader();
    reader.onload = (e) => { uploadedImage = e.target.result; };
    reader.readAsDataURL(file);
}

function socialLogin(provider) {
    showToast(provider.charAt(0).toUpperCase() + provider.slice(1) + ' login coming soon!', 'error');
}

function showRegister() { showToast('Registration coming soon!', 'error'); }
function changeAvatar() { showToast('Avatar change coming soon!', 'error'); }
function setVipLevel() { showToast('VIP level upgrade coming soon!', 'error'); }
function showChat() { showToast('Chat feature coming soon!', 'error'); }
function showTerms() { showToast('Terms & Conditions coming soon!', 'error'); }
function changePassword() { showToast('Password change coming soon!', 'error'); }

function showMailbox() { showPage('mailbox'); }
function showSettings() { showPage('settings'); }

function copyUserId() {
    const id = document.getElementById('profileUserId').textContent;
    navigator.clipboard.writeText(id).then(() => showToast('ID copied to clipboard!'));
}

function showCollabModal() { document.getElementById('collabModal').style.display = 'flex'; }
function closeCollabModal() { document.getElementById('collabModal').style.display = 'none'; }

function sendCollabRequest() {
    const friendId = document.getElementById('collabFriendId').value.trim();
    if (!friendId) return showToast('Please enter a friend ID', 'error');
    const oddsUserId = getUserId();
    fetch(API + '/collab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oddsUserId, friendId })
    }).then(() => {
        showToast('Collab request sent!');
        closeCollabModal();
    }).catch(() => {
        showToast('Collab request sent!');
        closeCollabModal();
    });
}

function showAbout() { showToast('ODDS96 VIP Helper Center v1.0 (SQLite)', 'success'); }

function showHowToUse() {
    showPage('home');
    document.querySelector('.how-it-works').scrollIntoView({ behavior: 'smooth' });
}

function toggleSetting(el) {
    el.classList.toggle('active');
    showToast('Setting updated!');
}
