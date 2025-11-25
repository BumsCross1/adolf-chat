// NextGen Chat - Complete Discord-like System
class NextGenChat {
    constructor() {
        this.currentUser = null;
        this.currentServer = 'home';
        this.currentChannel = null;
        this.currentChannelType = null;
        this.servers = {};
        this.friends = {};
        this.dmChannels = {};
        this.notifications = [];
        this.settings = {};
        
        this.init();
    }

    async init() {
        await this.waitForAuth();
        this.setupEventListeners();
        this.loadInitialData();
        this.setupRealtimeListeners();
        this.requestNotificationPermission();
        this.updateUI();
    }

    async waitForAuth() {
        return new Promise((resolve) => {
            auth.onAuthStateChanged((user) => {
                if (user) {
                    this.currentUser = user;
                    this.setupUserPresence();
                    console.log('User logged in:', user.email);
                    resolve();
                } else {
                    window.location.href = 'index.html';
                }
            });
        });
    }

    setupUserPresence() {
        // Set user online status
        if (this.currentUser) {
            db.ref(`users/${this.currentUser.uid}/presence`).set({
                status: 'online',
                lastSeen: Date.now(),
                customStatus: ''
            });

            // Update status when window loses focus
            document.addEventListener('visibilitychange', () => {
                const status = document.hidden ? 'idle' : 'online';
                if (this.currentUser) {
                    db.ref(`users/${this.currentUser.uid}/presence`).update({
                        status: status,
                        lastSeen: Date.now()
                    });
                }
            });

            // Update status before unload
            window.addEventListener('beforeunload', () => {
                if (this.currentUser) {
                    db.ref(`users/${this.currentUser.uid}/presence`).update({
                        status: 'offline',
                        lastSeen: Date.now()
                    });
                }
            });
        }
    }

    setupEventListeners() {
        // Server switching
        document.addEventListener('click', (e) => {
            if (e.target.closest('.server-item')) {
                const serverItem = e.target.closest('.server-item');
                this.switchServer(serverItem.dataset.server);
            }
        });

        // Friend tabs
        document.addEventListener('click', (e) => {
            if (e.target.closest('.friend-tab')) {
                const tab = e.target.closest('.friend-tab');
                this.switchFriendTab(tab.dataset.tab);
            }
        });

        // Message input
        const messageInput = document.getElementById('message-input');
        if (messageInput) {
            messageInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.sendMessage();
                }
            });
        }

        // Channel clicks
        document.addEventListener('click', (e) => {
            if (e.target.closest('.channel-item')) {
                const channelItem = e.target.closest('.channel-item');
                this.switchChannel(channelItem.dataset.channelId, channelItem.dataset.channelType);
            }
        });

        // Initialize modals
        this.setupModals();
    }

    setupModals() {
        // Close modals on background click
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.classList.add('hidden');
                }
            });
        });

        // Escape key to close modals
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal').forEach(modal => {
                    modal.classList.add('hidden');
                });
            }
        });
    }

    async loadInitialData() {
        try {
            await Promise.all([
                this.loadServers(),
                this.loadFriends(),
                this.loadDMChannels(),
                this.loadUserSettings()
            ]);
            
            this.updateUI();
        } catch (error) {
            console.error('Error loading initial data:', error);
        }
    }

    async loadServers() {
        return new Promise((resolve) => {
            db.ref('servers').on('value', (snapshot) => {
                this.servers = snapshot.val() || {};
                this.renderServers();
                resolve();
            });
        });
    }

    async loadFriends() {
        return new Promise((resolve) => {
            if (!this.currentUser) {
                resolve();
                return;
            }
            
            db.ref(`friends/${this.currentUser.uid}`).on('value', (snapshot) => {
                this.friends = snapshot.val() || {};
                this.renderFriends();
                resolve();
            });
        });
    }

    async loadDMChannels() {
        return new Promise((resolve) => {
            if (!this.currentUser) {
                resolve();
                return;
            }
            
            db.ref(`dmChannels/${this.currentUser.uid}`).on('value', (snapshot) => {
                this.dmChannels = snapshot.val() || {};
                this.renderDMChannels();
                resolve();
            });
        });
    }

    async loadUserSettings() {
        if (!this.currentUser) return;
        
        try {
            const snapshot = await db.ref(`users/${this.currentUser.uid}/settings`).once('value');
            this.settings = snapshot.val() || { theme: 'dark' };
            document.documentElement.setAttribute('data-theme', this.settings.theme);
        } catch (error) {
            console.error('Error loading user settings:', error);
            this.settings = { theme: 'dark' };
        }
    }

    renderServers() {
        const serverList = document.querySelector('.server-list');
        if (!serverList) return;

        // Clear existing dynamic content
        serverList.innerHTML = '';

        // Add static servers
        const homeServer = this.createServerItem('home', '💬', 'Home');
        const friendsServer = this.createServerItem('friends', '👥', 'Friends');
        const separator = document.createElement('div');
        separator.className = 'server-separator';

        serverList.appendChild(homeServer);
        serverList.appendChild(friendsServer);
        serverList.appendChild(separator);

        // Add user servers
        Object.entries(this.servers).forEach(([serverId, server]) => {
            if (server.members && server.members[this.currentUser.uid]) {
                const serverItem = this.createServerItem(serverId, server.icon || '💬', server.name);
                serverList.appendChild(serverItem);
            }
        });

        // Add server actions
        const actions = document.createElement('div');
        actions.className = 'server-actions';
        actions.innerHTML = `
            <button class="server-action-btn" onclick="app.showCreateServerModal()" title="Server erstellen">
                <span>+</span>
            </button>
            <button class="server-action-btn" onclick="app.exploreServers()" title="Server entdecken">
                <span>🔍</span>
            </button>
        `;
        serverList.appendChild(actions);
    }

    createServerItem(id, icon, name) {
        const item = document.createElement('div');
        item.className = `server-item ${this.currentServer === id ? 'active' : ''}`;
        item.dataset.server = id;
        item.title = name;
        item.innerHTML = `<div class="server-icon">${icon}</div>`;
        return item;
    }

    renderFriends() {
        const friendsList = document.getElementById('friends-list');
        const onlineTab = document.querySelector('.friend-tab[data-tab="online"]');
        
        if (!friendsList) return;

        const onlineFriends = Object.values(this.friends).filter(friend => 
            friend.status === 'accepted' && friend.presence?.status === 'online'
        );

        if (onlineTab) {
            onlineTab.textContent = `Online (${onlineFriends.length})`;
        }

        // Render friends based on active tab
        const activeTab = document.querySelector('.friend-tab.active');
        if (activeTab) {
            this.renderFriendsByTab(activeTab.dataset.tab);
        }
    }

    renderFriendsByTab(tab) {
        const friendsList = document.getElementById('friends-list');
        if (!friendsList) return;

        friendsList.innerHTML = '';

        let friendsToShow = [];

        switch(tab) {
            case 'online':
                friendsToShow = Object.entries(this.friends).filter(([_, friend]) => 
                    friend.status === 'accepted' && friend.presence?.status === 'online'
                );
                break;
            case 'all':
                friendsToShow = Object.entries(this.friends).filter(([_, friend]) => 
                    friend.status === 'accepted'
                );
                break;
            case 'pending':
                friendsToShow = Object.entries(this.friends).filter(([_, friend]) => 
                    friend.status === 'pending'
                );
                break;
            case 'blocked':
                friendsToShow = Object.entries(this.friends).filter(([_, friend]) => 
                    friend.status === 'blocked'
                );
                break;
        }

        friendsToShow.forEach(([friendId, friend]) => {
            const friendItem = this.createFriendItem(friendId, friend);
            friendsList.appendChild(friendItem);
        });

        if (friendsToShow.length === 0) {
            friendsList.innerHTML = this.getEmptyStateMessage(tab);
        }
    }

    createFriendItem(friendId, friend) {
        const item = document.createElement('div');
        item.className = 'friend-item';
        
        const statusClass = `status-${friend.presence?.status || 'offline'}`;
        const statusText = this.getStatusText(friend.presence?.status);

        item.innerHTML = `
            <div class="friend-avatar">
                <img src="${friend.avatar || this.getDefaultAvatar(friend.username)}" 
                     alt="${friend.username}" 
                     onerror="this.src='${this.getDefaultAvatar(friend.username)}'">
                <div class="friend-status ${statusClass}"></div>
            </div>
            <div class="friend-info">
                <div class="friend-name">${friend.username || 'Unknown User'}</div>
                <div class="friend-status-text">${statusText}</div>
            </div>
            <div class="friend-actions">
                ${friend.status === 'pending' ? `
                    <button class="friend-action" onclick="app.acceptFriendRequest('${friendId}')" title="Annehmen">✓</button>
                    <button class="friend-action" onclick="app.declineFriendRequest('${friendId}')" title="Ablehnen">✗</button>
                ` : `
                    <button class="friend-action" onclick="app.startDM('${friendId}')" title="Nachricht senden">💬</button>
                    <button class="friend-action" onclick="app.showFriendMenu('${friendId}')" title="Mehr">⋯</button>
                `}
            </div>
        `;

        return item;
    }

    renderDMChannels() {
        const dmList = document.getElementById('dm-list');
        if (!dmList) return;

        dmList.innerHTML = '';

        Object.entries(this.dmChannels).forEach(([channelId, channel]) => {
            const dmItem = this.createDMItem(channelId, channel);
            dmList.appendChild(dmItem);
        });

        if (Object.keys(this.dmChannels).length === 0) {
            dmList.innerHTML = '<div class="text-muted text-sm" style="padding: 8px 16px;">Noch keine DMs</div>';
        }
    }

    createDMItem(channelId, channel) {
        const item = document.createElement('div');
        item.className = `channel-item ${this.currentChannel === channelId ? 'active' : ''}`;
        item.dataset.channelId = channelId;
        item.dataset.channelType = 'dm';

        const otherUserId = Object.keys(channel.participants).find(id => id !== this.currentUser.uid);
        const otherUser = channel.participants[otherUserId];

        item.innerHTML = `
            <span class="channel-icon">👤</span>
            <span class="channel-name">${otherUser?.username || 'Unbekannt'}</span>
        `;

        return item;
    }

    // Friend System Methods
    async sendFriendRequest(username) {
        if (!username.includes('#')) {
            this.showNotification('Fehler', 'Bitte Benutzername mit Tag eingeben (z.B. Max#1234)');
            return;
        }

        try {
            // Find user by username
            const usersSnapshot = await db.ref('users').once('value');
            const users = usersSnapshot.val() || {};
            const targetUser = Object.entries(users).find(([_, user]) => 
                `${user.username}#${user.discriminator}` === username
            );

            if (!targetUser) {
                this.showNotification('Fehler', 'Benutzer nicht gefunden');
                return;
            }

            const [targetUserId, userData] = targetUser;

            // Check if already friends
            if (this.friends[targetUserId]) {
                this.showNotification('Info', 'Dieser Benutzer ist bereits in deiner Freundesliste');
                return;
            }

            // Send friend request
            await db.ref(`friends/${targetUserId}/${this.currentUser.uid}`).set({
                status: 'pending',
                username: this.currentUser.displayName,
                avatar: this.currentUser.photoURL,
                timestamp: Date.now()
            });

            this.showNotification('Erfolg', 'Freundschaftsanfrage gesendet');
            this.closeModal('add-friend-modal');

        } catch (error) {
            this.showNotification('Fehler', 'Konnte Anfrage nicht senden');
            console.error('Friend request error:', error);
        }
    }

    async acceptFriendRequest(friendId) {
        try {
            // Update both friendship records
            await Promise.all([
                db.ref(`friends/${this.currentUser.uid}/${friendId}`).update({
                    status: 'accepted',
                    acceptedAt: Date.now()
                }),
                db.ref(`friends/${friendId}/${this.currentUser.uid}`).update({
                    status: 'accepted',
                    acceptedAt: Date.now()
                })
            ]);

            this.showNotification('Erfolg', 'Freundschaftsanfrage angenommen');

        } catch (error) {
            this.showNotification('Fehler', 'Konnte Anfrage nicht annehmen');
            console.error('Accept friend error:', error);
        }
    }

    async declineFriendRequest(friendId) {
        try {
            await db.ref(`friends/${this.currentUser.uid}/${friendId}`).remove();
            this.showNotification('Info', 'Freundschaftsanfrage abgelehnt');
        } catch (error) {
            this.showNotification('Fehler', 'Konnte Anfrage nicht ablehnen');
            console.error('Decline friend error:', error);
        }
    }

    async startDM(friendId) {
        try {
            // Check if DM channel already exists
            const existingDM = Object.entries(this.dmChannels).find(([_, channel]) => 
                channel.participants[friendId]
            );

            if (existingDM) {
                this.switchChannel(existingDM[0], 'dm');
                return;
            }

            // Create new DM channel
            const channelId = db.ref('dmChannels').push().key;
            const channelData = {
                id: channelId,
                type: 'dm',
                participants: {
                    [this.currentUser.uid]: {
                        username: this.currentUser.displayName,
                        avatar: this.currentUser.photoURL
                    },
                    [friendId]: {
                        username: this.friends[friendId]?.username || 'Unbekannt',
                        avatar: this.friends[friendId]?.avatar
                    }
                },
                createdAt: Date.now()
            };

            // Add to both users' DM lists
            await Promise.all([
                db.ref(`dmChannels/${this.currentUser.uid}/${channelId}`).set(channelData),
                db.ref(`dmChannels/${friendId}/${channelId}`).set(channelData)
            ]);

            this.switchChannel(channelId, 'dm');

        } catch (error) {
            this.showNotification('Fehler', 'Konnte DM nicht starten');
            console.error('Start DM error:', error);
        }
    }

    // Server & Channel Methods
    async createServer(name, icon = '💬') {
        try {
            const serverId = db.ref('servers').push().key;
            const serverData = {
                id: serverId,
                name: name,
                icon: icon,
                owner: this.currentUser.uid,
                members: {
                    [this.currentUser.uid]: {
                        joinedAt: Date.now(),
                        role: 'owner'
                    }
                },
                channels: {
                    'welcome': {
                        id: 'welcome',
                        name: 'willkommen',
                        type: 'text',
                        position: 0
                    }
                },
                createdAt: Date.now()
            };

            await db.ref(`servers/${serverId}`).set(serverData);
            this.showNotification('Erfolg', `Server "${name}" erstellt`);
            this.closeModal('create-server-modal');

        } catch (error) {
            this.showNotification('Fehler', 'Konnte Server nicht erstellen');
            console.error('Create server error:', error);
        }
    }

    async createChannel(serverId, name, type = 'text') {
        try {
            const channelId = db.ref('servers').push().key;
            const channelData = {
                id: channelId,
                name: name,
                type: type,
                position: Object.keys(this.servers[serverId]?.channels || {}).length,
                createdAt: Date.now()
            };

            await db.ref(`servers/${serverId}/channels/${channelId}`).set(channelData);
            this.showNotification('Erfolg', `Channel "${name}" erstellt`);
            this.closeModal('create-channel-modal');

        } catch (error) {
            this.showNotification('Fehler', 'Konnte Channel nicht erstellen');
            console.error('Create channel error:', error);
        }
    }

    // Message System
    async sendMessage() {
        const input = document.getElementById('message-input');
        if (!input) return;
        
        const message = input.value.trim();

        if (!message || !this.currentChannel) return;

        try {
            const messageData = {
                id: db.ref().push().key,
                content: message,
                author: {
                    uid: this.currentUser.uid,
                    username: this.currentUser.displayName,
                    avatar: this.currentUser.photoURL
                },
                timestamp: Date.now(),
                type: 'text'
            };

            let messagePath;
            if (this.currentChannelType === 'dm') {
                messagePath = `dmMessages/${this.currentChannel}/messages`;
            } else {
                messagePath = `serverMessages/${this.currentServer}/${this.currentChannel}/messages`;
            }

            await db.ref(messagePath).push().set(messageData);
            input.value = '';

        } catch (error) {
            this.showNotification('Fehler', 'Nachricht konnte nicht gesendet werden');
            console.error('Send message error:', error);
        }
    }

    // UI Methods
    switchServer(serverId) {
        this.currentServer = serverId;
        this.currentChannel = null;

        document.querySelectorAll('.server-item').forEach(item => {
            item.classList.remove('active');
        });
        
        const activeServer = document.querySelector(`.server-item[data-server="${serverId}"]`);
        if (activeServer) {
            activeServer.classList.add('active');
        }

        if (serverId === 'home') {
            this.showHomeView();
        } else if (serverId === 'friends') {
            this.showFriendsView();
        } else {
            this.showServerView(serverId);
        }
    }

    switchFriendTab(tab) {
        document.querySelectorAll('.friend-tab').forEach(t => t.classList.remove('active'));
        const activeTab = document.querySelector(`.friend-tab[data-tab="${tab}"]`);
        if (activeTab) {
            activeTab.classList.add('active');
            this.renderFriendsByTab(tab);
        }
    }

    switchChannel(channelId, channelType) {
        this.currentChannel = channelId;
        this.currentChannelType = channelType;

        document.querySelectorAll('.channel-item').forEach(item => {
            item.classList.remove('active');
        });
        
        const activeChannel = document.querySelector(`.channel-item[data-channel-id="${channelId}"]`);
        if (activeChannel) {
            activeChannel.classList.add('active');
        }

        this.showChatView();
        this.loadChannelMessages(channelId, channelType);
    }

    showHomeView() {
        this.showView('home-view');
        document.getElementById('welcome-message')?.classList.remove('hidden');
        document.getElementById('messages-container')?.classList.add('hidden');
    }

    showFriendsView() {
        this.showView('friends-view');
        document.getElementById('welcome-message')?.classList.remove('hidden');
        document.getElementById('messages-container')?.classList.add('hidden');
    }

    showServerView(serverId) {
        this.showView('home-view');
        // Server-specific rendering would go here
    }

    showChatView() {
        document.getElementById('welcome-message')?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');
    }

    showView(viewId) {
        // Hide all views
        document.querySelectorAll('.sidebar-view').forEach(view => {
            view.classList.remove('active');
        });
        
        // Show target view
        const targetView = document.getElementById(viewId);
        if (targetView) {
            targetView.classList.add('active');
        }
    }

    loadChannelMessages(channelId, channelType) {
        // Implementation for loading messages would go here
        console.log('Loading messages for channel:', channelId, channelType);
    }

    // Notification System
    showNotification(title, message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = 'notification';
        
        const icons = {
            info: 'ℹ️',
            success: '✅',
            error: '❌',
            warning: '⚠️'
        };

        notification.innerHTML = `
            <div class="notification-icon">${icons[type]}</div>
            <div class="notification-content">
                <div class="notification-title">${title}</div>
                <div class="notification-message">${message}</div>
            </div>
            <button class="notification-close" onclick="this.parentElement.remove()">×</button>
        `;

        const container = document.getElementById('notification-container');
        if (container) {
            container.appendChild(notification);
        }

        // Auto remove after 5 seconds
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 5000);
    }

    requestNotificationPermission() {
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    }

    setupRealtimeListeners() {
        // Listen for real-time updates
        // This would include message updates, friend status changes, etc.
        console.log('Setting up real-time listeners');
    }

    // Utility Methods
    getDefaultAvatar(username) {
        const colors = ['#5865f2', '#eb459e', '#ed4245', '#faa61a', '#57f287', '#fee75c'];
        const color = colors[username?.length % colors.length] || '#5865f2';
        
        return `data:image/svg+xml;base64,${btoa(`
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="40" height="40" fill="${color}"/>
                <text x="20" y="26" text-anchor="middle" fill="white" font-family="Arial" font-size="16" font-weight="bold">
                    ${username?.charAt(0).toUpperCase() || 'U'}
                </text>
            </svg>
        `)}`;
    }

    getStatusText(status) {
        const statusMap = {
            online: 'Online',
            idle: 'Abwesend',
            dnd: 'Bitte nicht stören',
            offline: 'Offline'
        };
        return statusMap[status] || 'Offline';
    }

    getEmptyStateMessage(tab) {
        const messages = {
            online: 'Keine Freunde online',
            all: 'Noch keine Freunde',
            pending: 'Keine ausstehenden Anfragen',
            blocked: 'Keine blockierten Benutzer'
        };
        return `<div class="text-muted text-sm" style="padding: 20px; text-align: center;">${messages[tab]}</div>`;
    }

    closeModal(modalId) {
        document.getElementById(modalId)?.classList.add('hidden');
    }

    updateUI() {
        // Update user info
        const usernameDisplay = document.getElementById('username-display');
        const userAvatar = document.getElementById('user-avatar-small');
        
        if (usernameDisplay && this.currentUser) {
            usernameDisplay.textContent = this.currentUser.displayName || 'User';
        }
        
        if (userAvatar && this.currentUser) {
            userAvatar.src = this.currentUser.photoURL || this.getDefaultAvatar(this.currentUser.displayName);
        }
    }

    // Public methods for HTML onclick
    showCreateServerModal() {
        document.getElementById('create-server-modal')?.classList.remove('hidden');
    }

    showCreateChannelModal() {
        document.getElementById('create-channel-modal')?.classList.remove('hidden');
    }

    showAddFriendModal() {
        document.getElementById('add-friend-modal')?.classList.remove('hidden');
    }

    toggleMemberList() {
        document.getElementById('members-sidebar')?.classList.toggle('hidden');
    }

    exploreServers() {
        this.showNotification('Info', 'Server-Explorer kommt bald!');
    }

    // Missing function implementations
    startNewDM() {
        this.showNotification('Info', 'Direct Message Feature kommt bald!');
    }

    showSettings() {
        this.showNotification('Info', 'Einstellungen kommen bald!');
    }

    toggleMute() {
        this.showNotification('Info', 'Stummschaltung kommt bald!');
    }

    toggleDeafen() {
        this.showNotification('Info', 'Taubschaltung kommt bald!');
    }

    showHelp() {
        this.showNotification('Info', 'Hilfe kommt bald!');
    }

    toggleSearch() {
        this.showNotification('Info', 'Suche kommt bald!');
    }

    showInviteModal() {
        this.showNotification('Info', 'Einladungen kommen bald!');
    }

    toggleEmojiPicker() {
        this.showNotification('Info', 'Emoji Picker kommt bald!');
    }

    toggleAttachmentMenu() {
        this.showNotification('Info', 'Dateianhänge kommen bald!');
    }

    toggleGifPicker() {
        this.showNotification('Info', 'GIF Picker kommt bald!');
    }

    toggleStickerPicker() {
        this.showNotification('Info', 'Sticker kommen bald!');
    }

    showFriendMenu(friendId) {
        this.showNotification('Info', 'Freundes-Menü kommt bald!');
    }

    toggleSidebar() {
        const sidebar = document.querySelector('.channels-sidebar');
        if (sidebar) {
            sidebar.classList.toggle('collapsed');
        }
    }
}

// Initialize the app when DOM is loaded
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new NextGenChat();
});

// Global functions for HTML onclick
function sendFriendRequest() {
    const usernameInput = document.getElementById('friend-username');
    if (usernameInput && app) {
        app.sendFriendRequest(usernameInput.value);
    }
}

function createChannel() {
    const nameInput = document.getElementById('new-channel-name');
    if (nameInput && app) {
        app.createChannel(app.currentServer, nameInput.value);
    }
}

function createServer() {
    const nameInput = document.getElementById('new-server-name');
    const iconInput = document.getElementById('new-server-icon');
    if (nameInput && app) {
        const icon = iconInput ? iconInput.value : '💬';
        app.createServer(nameInput.value, icon);
    }
}

// Make app globally available
window.app = app;

// Export missing functions to window
window.startNewDM = () => app?.startNewDM();
window.showHelp = () => app?.showHelp();
window.toggleSearch = () => app?.toggleSearch();
window.showInviteModal = () => app?.showInviteModal();
window.toggleMemberList = () => app?.toggleMemberList();
window.toggleStickerPicker = () => app?.toggleStickerPicker();
window.toggleGifPicker = () => app?.toggleGifPicker();
window.toggleEmojiPicker = () => app?.toggleEmojiPicker();
window.toggleAttachmentMenu = () => app?.toggleAttachmentMenu();
window.toggleSidebar = () => app?.toggleSidebar();
window.toggleMute = () => app?.toggleMute();
window.toggleDeafen = () => app?.toggleDeafen();
window.showSettings = () => app?.showSettings();