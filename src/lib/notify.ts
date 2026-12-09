/** Browser system notifications for schedule alerts. */

export function notificationSupport(): boolean {
	return typeof window !== 'undefined' && 'Notification' in window;
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
	if (!notificationSupport()) return 'unsupported';
	return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
	if (!notificationSupport()) return 'unsupported';
	if (Notification.permission === 'granted') return 'granted';
	if (Notification.permission === 'denied') return 'denied';
	try {
		return await Notification.requestPermission();
	} catch {
		return Notification.permission;
	}
}

export function showSystemNotification(
	title: string,
	body: string,
	tag?: string
): boolean {
	if (!notificationSupport() || Notification.permission !== 'granted') return false;
	try {
		const n = new Notification(title, {
			body,
			tag: tag ?? 'toki-schedule',
			icon: '/icon-192.png',
			badge: '/favicon.png',
			silent: false
		});
		n.onclick = () => {
			window.focus();
			n.close();
		};
		return true;
	} catch {
		return false;
	}
}
