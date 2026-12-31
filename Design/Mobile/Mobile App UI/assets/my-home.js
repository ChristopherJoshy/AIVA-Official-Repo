(function () {
  'use strict';

  const devices = [
    {
      id: 'light',
      name: 'Living room light',
      room: 'Living room',
      kind: 'light',
      on: true,
      state: 'On',
      switchable: true,
      health: 'good',
      healthLabel: 'Good',
      connection: 'Wi-Fi · Excellent',
      signal: 'Strong',
      battery: 'Wired',
      lastSeen: 'Active now'
    },
    {
      id: 'washer',
      name: 'Washing machine',
      room: 'Utility room',
      kind: 'washer',
      on: true,
      state: 'Running · 12 min left',
      switchable: false,
      health: 'good',
      healthLabel: 'Good',
      connection: 'Wi-Fi · Good',
      signal: 'Good',
      battery: 'Wired',
      lastSeen: 'Active now'
    },
    {
      id: 'vacuum',
      name: 'Robot vacuum',
      room: 'Upstairs',
      kind: 'vacuum',
      on: true,
      state: 'Cleaning',
      switchable: false,
      health: 'low',
      healthLabel: 'Low',
      connection: 'Wi-Fi · Excellent',
      signal: 'Strong',
      battery: '18%',
      lastSeen: 'Active now'
    },
    {
      id: 'tv',
      name: 'Living room TV',
      room: 'Living room',
      kind: 'tv',
      on: false,
      state: 'Off',
      switchable: true,
      health: 'good',
      healthLabel: 'Good',
      connection: 'Wi-Fi · Good',
      signal: 'Good',
      battery: 'Wired',
      lastSeen: '2 hours ago'
    },
    {
      id: 'laptop',
      name: 'Family laptop',
      room: 'Study',
      kind: 'laptop',
      on: true,
      state: 'On',
      switchable: false,
      health: 'good',
      healthLabel: 'Good',
      connection: 'Wi-Fi · Fair',
      signal: 'Fair',
      battery: '64%',
      lastSeen: 'Active now'
    },
    {
      id: 'phone',
      name: 'Kitchen Android phone',
      room: 'Kitchen',
      kind: 'phone',
      on: true,
      state: 'On',
      switchable: false,
      health: 'low',
      healthLabel: 'Low',
      connection: 'Wi-Fi · Good',
      signal: 'Good',
      battery: '24%',
      lastSeen: 'Active now'
    }
  ];

  const members = [
    {
      id: 'maya',
      name: 'Maya',
      role: 'Partner',
      initials: 'M',
      atHome: true,
      place: 'Kitchen',
      doing: 'Preparing lunch',
      lastTalked: '25 minutes ago',
      device: 'iPhone 15',
      battery: '71%',
      connection: 'Wi-Fi strong',
      active: 'Active now'
    },
    {
      id: 'daniel',
      name: 'Daniel',
      role: 'Son',
      initials: 'D',
      atHome: false,
      place: 'Northfield School',
      doing: 'In class until 3:30 PM',
      lastTalked: '2 hours ago',
      device: 'Pixel 8a',
      battery: '48%',
      connection: 'Wi-Fi fair',
      active: '12 minutes ago'
    },
    {
      id: 'ruth',
      name: 'Ruth',
      role: 'Mother',
      initials: 'R',
      atHome: false,
      place: 'Last seen at Riverside Clinic',
      doing: 'Checkup · awaiting check-in',
      lastTalked: 'Yesterday, 6:40 PM',
      device: 'Galaxy S23',
      battery: '82%',
      connection: 'Mobile data',
      active: '1 hour ago'
    }
  ];

  const alertCopy = {
    all: 'notifications',
    safety: 'safety alerts',
    battery: 'battery alerts',
    mail: 'mail alerts'
  };

  const notificationCopy = {
    safety: 'Safety',
    battery: 'Battery',
    mail: 'Mail'
  };

  let notifications = [
    {
      id: 'door',
      category: 'safety',
      icon: 'door',
      title: 'Back door open',
      desc: 'Open for 6 minutes',
      time: '2 min ago',
      unread: true,
      detail: 'The back door has been open for 6 minutes. AIVA is watching the hallway and will alert you if anyone enters.',
      actions: [
        { id: 'review', label: 'Mark reviewed', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    },
    {
      id: 'ruth-check',
      category: 'safety',
      icon: 'attention',
      title: 'Ruth missed her check-in',
      desc: 'Expected 15 minutes ago',
      time: '15 min ago',
      unread: true,
      detail: 'Ruth last checked in at Riverside Clinic. Her phone was active an hour ago. Her current location is unconfirmed.',
      actions: [
        { id: 'review', label: 'Mark reviewed', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    },
    {
      id: 'window',
      category: 'safety',
      icon: 'window',
      title: 'Guest room window open',
      desc: 'Rain expected at 6:00 PM',
      time: '18 min ago',
      unread: true,
      detail: 'The guest room window is open. Rain is expected at 6:00 PM, so it should be closed before then.',
      actions: [
        { id: 'review', label: 'Mark reviewed', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    },
    {
      id: 'vacuum',
      category: 'battery',
      icon: 'vacuum',
      title: 'Robot vacuum at 18%',
      desc: 'Not enough charge to finish upstairs',
      time: '25 min ago',
      unread: true,
      detail: 'The robot vacuum has 18% battery left and is still cleaning upstairs. It needs about 40 minutes to finish the upper floor.',
      actions: [
        { id: 'dock-vacuum', label: 'Send to dock', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    },
    {
      id: 'phone',
      category: 'battery',
      icon: 'phone',
      title: 'Kitchen phone at 24%',
      desc: 'Below your 30% alert',
      time: '40 min ago',
      unread: true,
      detail: 'The kitchen Android phone is at 24%. With current use it should last about 3 more hours.',
      actions: [
        { id: 'review', label: 'Mark reviewed', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    },
    {
      id: 'school',
      category: 'mail',
      icon: 'mail',
      title: 'School trip form due Thursday',
      desc: 'Daniel’s museum consent form needs a signature',
      time: '1 hr ago',
      unread: true,
      detail: 'Northfield School sent the consent form for Daniel’s museum trip. It needs a signature by Thursday.',
      mail: {
        from: 'Northfield School',
        subject: 'Museum trip consent form',
        received: 'Today, 9:12 AM'
      },
      actions: [
        { id: 'mark-read', label: 'Mark as read', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    },
    {
      id: 'energy',
      category: 'mail',
      icon: 'mail',
      title: 'Energy bill due 4 January',
      desc: '$84.20 for November',
      time: '3 hr ago',
      unread: false,
      detail: 'Brightline Energy’s November bill is $84.20. Payment is due on 4 January.',
      mail: {
        from: 'Brightline Energy',
        subject: 'Your November bill',
        received: 'Today, 7:04 AM'
      },
      actions: [
        { id: 'mark-read', label: 'Mark as read', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    },
    {
      id: 'review',
      category: 'mail',
      icon: 'mail',
      title: 'Design review moved to 2:00 PM',
      desc: 'Priya asked for the latest deck beforehand',
      time: '5 hr ago',
      unread: false,
      detail: 'Priya moved Thursday’s design review to 2:00 PM and asked for the latest deck before the meeting.',
      mail: {
        from: 'Priya Raman',
        subject: 'Thursday review → 2 PM',
        received: 'Today, 6:31 AM'
      },
      actions: [
        { id: 'mark-read', label: 'Mark as read', primary: true },
        { id: 'dismiss', label: 'Dismiss' }
      ]
    }
  ];

  const extraDevices = [];
  const expandedDevices = new Set();
  const expandedMembers = new Set();
  const expandedNotifications = new Set();

  let deviceFilter = 'on';
  let notificationFilter = 'all';

  const deviceList = document.getElementById('mh-device-list');
  const deviceCount = document.getElementById('mh-device-count');
  const deviceEmpty = document.getElementById('mh-device-empty');
  const deviceFilters = Array.from(document.querySelectorAll('[data-device-filter]'));
  const stats = document.getElementById('mh-stats');
  const familyList = document.getElementById('mh-family-list');
  const myHomeStatus = document.getElementById('mh-status');
  const notificationList = document.getElementById('nt-list');
  const notificationEmpty = document.getElementById('nt-empty');
  const notificationCount = document.getElementById('nt-count');
  const notificationFilters = Array.from(document.querySelectorAll('[data-nt-filter]'));
  const markAllButton = document.getElementById('nt-mark-all');
  const notificationStatus = document.getElementById('nt-status');

  if (!deviceList || !notificationList) return;

  function icon(name, className) {
    return `<svg class="od-icon${className ? ' ' + className : ''}" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
  }

  function announce(element, message) {
    if (!element) return;
    element.textContent = '';
    window.setTimeout(() => {
      element.textContent = message;
    }, 20);
  }

  function allDevices() {
    return devices.concat(extraDevices);
  }

  function deviceMatchesFilter(device) {
    if (deviceFilter === 'on') return device.on;
    if (deviceFilter === 'care') return device.health === 'low' || device.health === 'offline';
    return true;
  }

  function deviceStateText(device) {
    return `${device.state} · ${device.connection}`;
  }

  function healthIcon(health) {
    if (health === 'low') return 'attention';
    if (health === 'offline') return 'wifi-off';
    return 'check';
  }

  function deviceRow(device) {
    const open = expandedDevices.has(device.id);
    const bodyId = `mh-device-body-${device.id}`;
    return `
      <li class="mh-device" data-device-id="${device.id}">
        <button class="mh-device-main" type="button" data-device-main="${device.id}" data-key="main:${device.id}"
          aria-expanded="${open}" aria-controls="${bodyId}">
          <span class="mh-device-icon">${icon(device.kind)}</span>
          <span class="od-field od-fill">
            <span class="mh-device-name">${device.name}</span>
            <span class="mh-device-sub">${deviceStateText(device)}</span>
          </span>
          <span class="mh-health" data-health="${device.health}">${icon(healthIcon(device.health))}${device.healthLabel}</span>
          ${icon('chevron', 'mh-chevron')}
        </button>
        <div class="mh-device-body" id="${bodyId}" ${open ? '' : 'hidden'}>
          <dl class="mh-metrics">
            <div class="mh-metric"><dt>Connection</dt><dd>${device.connection}</dd></div>
            <div class="mh-metric"><dt>Health</dt><dd>${device.health === 'good' ? 'Healthy' : device.health === 'low' ? 'Needs attention' : 'Offline'}</dd></div>
            <div class="mh-metric"><dt>Battery</dt><dd>${device.battery}</dd></div>
            <div class="mh-metric"><dt>Signal</dt><dd>${device.signal}</dd></div>
            <div class="mh-metric"><dt>Last seen</dt><dd>${device.lastSeen}</dd></div>
            <div class="mh-metric"><dt>Room</dt><dd>${device.room}</dd></div>
          </dl>
          ${device.switchable ? `<div class="mh-actions"><button class="mh-action" type="button" data-device-action="toggle" data-device-id="${device.id}" data-key="toggle:${device.id}">${icon('light')}${device.on ? 'Turn off' : 'Turn on'}</button></div>` : ''}
        </div>
      </li>`;
  }

  function filteredDevices() {
    return allDevices().filter(deviceMatchesFilter);
  }

  function renderDeviceStats() {
    const list = allDevices();
    const onCount = list.filter((device) => device.on).length;
    const careCount = list.filter((device) => device.health === 'low' || device.health === 'offline').length;
    const homeCount = members.filter((member) => member.atHome).length;
    if (!stats) return;
    stats.innerHTML = `
      <div class="mh-stat"><span class="mh-stat-value">${onCount}</span><span class="mh-stat-label">Devices on</span></div>
      <div class="mh-stat"><span class="mh-stat-value">${careCount}</span><span class="mh-stat-label">Devices need care</span></div>
      <div class="mh-stat"><span class="mh-stat-value">${homeCount}</span><span class="mh-stat-label">Family at home</span></div>`;
  }

  function restoreFocus(root, key) {
    if (!key) return;
    window.requestAnimationFrame(() => {
      const target = root.querySelector(`[data-key="${key}"]`);
      if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
    });
  }

  function renderDevices(focusKey) {
    const visible = filteredDevices();
    deviceList.innerHTML = visible.map(deviceRow).join('');
    if (deviceEmpty) deviceEmpty.hidden = visible.length > 0;
    if (deviceCount) {
      const onCount = allDevices().filter((device) => device.on).length;
      deviceCount.textContent = `${onCount} of ${allDevices().length} devices powered on`;
    }
    renderDeviceStats();
    restoreFocus(deviceList, focusKey);
  }

  function updateDeviceFilterState() {
    for (const button of deviceFilters) {
      button.setAttribute('aria-pressed', String(button.dataset.deviceFilter === deviceFilter));
    }
  }

  function memberRow(member) {
    const open = expandedMembers.has(member.id);
    const bodyId = `mh-member-body-${member.id}`;
    return `
      <li class="mh-member-item">
        <button class="mh-member" type="button" data-member="${member.id}" data-key="member:${member.id}"
          aria-expanded="${open}" aria-controls="${bodyId}">
          <span class="mh-avatar" aria-hidden="true">${member.initials}</span>
          <span class="od-field od-fill">
            <span class="mh-member-name">${member.name} <span class="mh-count">${member.role}</span></span>
            <span class="mh-member-now">${member.atHome ? 'At home' : 'Away'} · ${member.place}</span>
            <span class="mh-member-last">Now: ${member.doing} · Last talked ${member.lastTalked}</span>
          </span>
          ${icon('chevron', 'mh-chevron')}
        </button>
        <div class="mh-member-body" id="${bodyId}" ${open ? '' : 'hidden'}>
          <dl class="mh-metrics" style="border-top: 1px solid var(--line);">
            <div class="mh-metric"><dt>Status</dt><dd>${member.atHome ? 'At home' : 'Away'}</dd></div>
            <div class="mh-metric"><dt>Doing now</dt><dd>${member.doing}</dd></div>
            <div class="mh-metric"><dt>Last talked</dt><dd>${member.lastTalked}</dd></div>
            <div class="mh-metric"><dt>Device</dt><dd>${member.device} · ${member.battery}</dd></div>
            <div class="mh-metric"><dt>Connection</dt><dd>${member.connection}</dd></div>
            <div class="mh-metric"><dt>Active</dt><dd>${member.active}</dd></div>
          </dl>
        </div>
      </li>`;
  }

  function renderMembers(focusKey) {
    if (!familyList) return;
    familyList.innerHTML = members.map(memberRow).join('');
    restoreFocus(familyList, focusKey);
  }

  function toggleDevice(device) {
    device.on = !device.on;
    device.lastSeen = 'Just now';
    device.state = device.on ? 'On' : 'Off';
    const remainsVisible = deviceMatchesFilter(device);
    renderDevices(remainsVisible ? `toggle:${device.id}` : null);
    if (!remainsVisible) {
      const activeFilter = deviceFilters.find((button) => button.dataset.deviceFilter === deviceFilter);
      activeFilter?.focus({ preventScroll: true });
    }
    announce(myHomeStatus, `${device.name} turned ${device.on ? 'on' : 'off'}.`);
  }

  if (deviceList) {
    deviceList.addEventListener('click', (event) => {
      const main = event.target.closest('[data-device-main]');
      if (main) {
        const id = main.dataset.deviceMain;
        if (expandedDevices.has(id)) expandedDevices.delete(id);
        else expandedDevices.add(id);
        renderDevices(`main:${id}`);
        return;
      }
      const action = event.target.closest('[data-device-action="toggle"]');
      if (!action) return;
      const device = allDevices().find((item) => item.id === action.dataset.deviceId);
      if (device) toggleDevice(device);
    });
  }

  for (const button of deviceFilters) {
    button.addEventListener('click', () => {
      deviceFilter = button.dataset.deviceFilter;
      updateDeviceFilterState();
      renderDevices();
    });
  }

  if (familyList) {
    familyList.addEventListener('click', (event) => {
      const button = event.target.closest('[data-member]');
      if (!button) return;
      const id = button.dataset.member;
      if (expandedMembers.has(id)) expandedMembers.delete(id);
      else expandedMembers.add(id);
      renderMembers(`member:${id}`);
      announce(myHomeStatus, `${id === 'maya' ? 'Maya' : id === 'daniel' ? 'Daniel' : 'Ruth'} details ${expandedMembers.has(id) ? 'opened' : 'closed'}.`);
    });
  }

  function notificationIcon(notification) {
    return notification.icon;
  }

  function notificationKicker(notification) {
    const severity = notification.category === 'safety' ? (notification.id === 'window' ? 'Notice' : 'Check now') : notification.category === 'battery' ? 'Low' : 'Important';
    const handled = (notification.resolved ? 'Reviewed' : severity) + ' · ';
    const unread = notification.unread ? '<span class="nt-dot" aria-hidden="true"></span><span class="sr-only">Unread</span>' : '';
    return `${handled}${notificationCopy[notification.category]} · ${notification.time}${unread}`;
  }

  function notificationMail(notification) {
    if (!notification.mail) return '';
    return `
      <dl class="nt-mail">
        <div class="nt-mail-row"><dt>From</dt><dd>${notification.mail.from}</dd></div>
        <div class="nt-mail-row"><dt>Subject</dt><dd>${notification.mail.subject}</dd></div>
        <div class="nt-mail-row"><dt>Received</dt><dd>${notification.mail.received}</dd></div>
      </dl>`;
  }

  function notificationCard(notification) {
    const open = expandedNotifications.has(notification.id);
    const bodyId = `nt-body-${notification.id}`;
    return `
      <li class="nt-card" data-category="${notification.category}" data-resolved="${Boolean(notification.resolved)}">
        <button class="nt-card-head" type="button" data-nt-head="${notification.id}" data-key="head:${notification.id}"
          aria-expanded="${open}" aria-controls="${bodyId}">
          <span class="nt-icon">${icon(notificationIcon(notification))}</span>
          <span class="od-field od-fill">
            <span class="nt-kicker">${notificationKicker(notification)}</span>
            <span class="nt-title">${notification.title}</span>
            <span class="nt-desc">${notification.desc}</span>
          </span>
          ${icon('chevron', 'mh-chevron')}
        </button>
        <div class="nt-body" id="${bodyId}" ${open ? '' : 'hidden'}>
          <p class="nt-detail">${notification.detail}</p>
          ${notificationMail(notification)}
          <div class="nt-actions">
            ${notification.actions.filter(action => action.id === 'dismiss' || (!notification.resolved && action.id !== 'mark-read')).map((action) => `<button class="nt-action" type="button" data-nt-action="${action.id}" data-nt-id="${notification.id}" data-key="action:${notification.id}:${action.id}" ${action.primary ? 'data-primary="true"' : ''}>${action.label}</button>`).join('')}
          </div>
          <p class="nt-note" role="status">${notification.note || ''}</p>
        </div>
      </li>`;
  }

  function visibleNotifications() {
    if (notificationFilter === 'all') return notifications;
    return notifications.filter((notification) => notification.category === notificationFilter);
  }

  function updateNotificationCount() {
    if (!notificationCount) return;
    const unread = notifications.filter((notification) => notification.unread).length;
    notificationCount.innerHTML = unread > 0 ? `<strong>${unread}</strong> unread` : 'All read';
    if (markAllButton) markAllButton.disabled = unread === 0;
  }

  function renderNotifications(focusKey) {
    const visible = visibleNotifications();
    notificationList.innerHTML = visible.map(notificationCard).join('');
    if (notificationEmpty) {
      notificationEmpty.hidden = visible.length > 0;
      notificationEmpty.textContent = `No ${alertCopy[notificationFilter]} right now.`;
    }
    updateNotificationCount();
    restoreFocus(notificationList, focusKey);
  }

  function updateNotificationFilterState() {
    for (const button of notificationFilters) {
      button.setAttribute('aria-pressed', String(button.dataset.ntFilter === notificationFilter));
    }
  }

  function resolveNotification(notification, actionId) {
    if (actionId === 'dismiss') {
      const visible = visibleNotifications();
      const index = visible.findIndex((item) => item.id === notification.id);
      notifications = notifications.filter((item) => item.id !== notification.id);
      const next = visible[index + 1] || visible[index - 1];
      renderNotifications(next ? `head:${next.id}` : null);
      if (!next) notificationFilters.find(button => button.dataset.ntFilter === notificationFilter)?.focus();
      announce(notificationStatus, 'Notification dismissed.');
      return;
    }

    notification.unread = false;

    if (actionId === 'review') {
      notification.resolved = true;
      notification.note = 'Marked as reviewed by you.';
      announce(notificationStatus, 'Notification marked as reviewed.');
    } else if (actionId === 'dock-vacuum') {
      const vacuum = allDevices().find((device) => device.id === 'vacuum');
      if (vacuum) {
        vacuum.on = false;
        vacuum.state = 'Docked · Charging';
        vacuum.health = 'good';
        vacuum.healthLabel = 'Charging';
        vacuum.battery = '18% · charging';
        vacuum.lastSeen = 'Just now';
        renderDevices();
      }
      notification.resolved = true;
      notification.title = 'Robot vacuum charging';
      notification.desc = 'Docked · 18%';
      notification.detail = 'The vacuum is charging at its dock.';
      notification.note = 'AIVA sent the vacuum to its dock. Charging now.';
      announce(notificationStatus, 'Vacuum sent to its dock.');
    } else if (actionId === 'mark-read') {
      notification.note = 'Marked as read.';
      announce(notificationStatus, 'Marked as read.');
    }

    renderNotifications(`head:${notification.id}`);
  }

  if (notificationList) {
    notificationList.addEventListener('click', (event) => {
      const head = event.target.closest('[data-nt-head]');
      if (head) {
        const id = head.dataset.ntHead;
        const notification = notifications.find((item) => item.id === id);
        if (!notification) return;
        if (expandedNotifications.has(id)) expandedNotifications.delete(id);
        else {
          expandedNotifications.add(id);
          notification.unread = false;
        }
        renderNotifications(`head:${id}`);
        return;
      }
      const action = event.target.closest('[data-nt-action]');
      if (!action) return;
      const notification = notifications.find((item) => item.id === action.dataset.ntId);
      if (notification) resolveNotification(notification, action.dataset.ntAction);
    });
  }

  for (const button of notificationFilters) {
    button.addEventListener('click', () => {
      notificationFilter = button.dataset.ntFilter;
      updateNotificationFilterState();
      renderNotifications();
    });
  }

  if (markAllButton) {
    markAllButton.addEventListener('click', () => {
      for (const notification of notifications) notification.unread = false;
      renderNotifications();
      notificationFilters.find(button => button.dataset.ntFilter === notificationFilter)?.focus({ preventScroll: true });
      announce(notificationStatus, 'All notifications marked as read.');
    });
  }

  document.addEventListener('aiva:connected-devices', (event) => {
    const incoming = event.detail && Array.isArray(event.detail.devices) ? event.detail.devices : [];
    const seen = new Set(allDevices().map((device) => device.name));
    let added = false;
    for (const item of incoming) {
      if (!item || !item.name || seen.has(item.name)) continue;
      seen.add(item.name);
      extraDevices.push({
        id: `paired-${item.id}`,
        name: item.name,
        room: 'Paired device',
        kind: item.kind || 'sensor',
        on: true,
        state: 'Connected',
        switchable: false,
        health: 'good',
        healthLabel: 'Good',
        connection: 'Wi-Fi · Good',
        signal: 'Good',
        battery: item.kind === 'sensor' ? 'Wired' : item.kind === 'phone' ? '76%' : '58%',
        lastSeen: 'Just now'
      });
      added = true;
    }
    if (!added) return;
    renderDeviceStats();
    renderDevices();
  });

  document.addEventListener('aiva:my-home-open', () => {
    renderDeviceStats();
    renderDevices();
    renderMembers();
  });

  document.addEventListener('aiva:notifications-open', () => {
    renderNotifications();
  });

  window.householdDevices={all:allDevices,refresh:renderDevices,remove(d){let list=devices.includes(d)?devices:extraDevices;list.splice(list.indexOf(d),1);renderDevices()}};
  updateDeviceFilterState();
  updateNotificationFilterState();
  renderDevices();
  renderMembers();
  renderNotifications();
})();
