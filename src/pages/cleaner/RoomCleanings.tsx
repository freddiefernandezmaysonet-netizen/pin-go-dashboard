import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cleanerRequest } from "../../api/cleaner";

type Room = { id: string; roomId: string; label: string; propertyName: string;
  departure: string; timezone: string; cleanedAt: string | null };

export function RoomCleanings({ userId, es }: { userId: string; es: boolean }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const rooms = useQuery({ queryKey: ["room-cleanings", userId],
    queryFn: () => cleanerRequest<{items: Room[]}>("/api/cleaner/room-cleanings"), refetchInterval: 60_000 });
  async function complete(room: Room) {
    setError(false);
    setSaving(true);
    try {
      await cleanerRequest(`/api/cleaner/room-cleanings/${encodeURIComponent(room.id)}/complete`, {
        method: "POST", body: JSON.stringify({roomId: room.roomId, departure: room.departure}),
      });
    } catch { setError(true); }
    finally { await rooms.refetch(); setSaving(false); }
  }
  if (rooms.isError || error) return <section role="alert">{es ? "No se pudo actualizar la lista de habitaciones." : "Could not update the room list."} <button onClick={() => {setError(false); void rooms.refetch();}}>{es ? "Actualizar" : "Refresh"}</button></section>;
  if (!rooms.data?.items.length) return null;
  return <section><h2>{es ? "Limpieza por habitación" : "Room cleaning"}</h2>
    {rooms.data.items.map(room => <article key={room.id}><h3>{room.propertyName} · {es ? "Habitación" : "Room"} {room.label}</h3>
      <p>{es ? "Salida" : "Check-out"} · {new Intl.DateTimeFormat(es ? "es-PR" : "en-US", {dateStyle:"medium", timeStyle:"short", timeZone:room.timezone}).format(new Date(room.departure))}</p>
      {room.cleanedAt ? <strong>{es ? "Limpieza completada" : "Cleaning completed"}</strong> :
        <button disabled={saving} onClick={() => void complete(room)}>{es ? "Marcar como limpia" : "Mark as cleaned"}</button>}
    </article>)}</section>;
}
