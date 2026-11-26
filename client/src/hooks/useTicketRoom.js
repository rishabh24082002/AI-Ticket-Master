import { useEffect, useState } from 'react';
import { useSocket } from '../socket/SocketProvider';

export function useTicketRoom(ticketId) {
  const socket = useSocket();
  const [typingUsers, setTypingUsers] = useState([]);

  useEffect(() => {
    if (!socket || !ticketId) return undefined;
    const join = () => socket.emit('ticket:join', { ticketId });
    if (socket.connected) join();
    socket.on('connect', join);

    const timers = new Map();
    const onTyping = ({ ticketId: id, user, isTyping }) => {
      if (id !== ticketId) return;
      clearTimeout(timers.get(user.id));
      setTypingUsers((prev) => {
        const others = prev.filter((u) => u.id !== user.id);
        return isTyping ? [...others, user] : others;
      });
      if (isTyping)
        timers.set(
          user.id,
          setTimeout(() => setTypingUsers((p) => p.filter((u) => u.id !== user.id)), 5000),
        );
    };
    socket.on('typing', onTyping);

    return () => {
      socket.off('connect', join);
      socket.off('typing', onTyping);
      timers.forEach(clearTimeout);
      socket.emit('ticket:leave', { ticketId });
      setTypingUsers([]);
    };
  }, [socket, ticketId]);

  const setTyping = (isTyping) => socket?.emit('typing', { ticketId, isTyping });

  return { typingUsers, setTyping, socket };
}
