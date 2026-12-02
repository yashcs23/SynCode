import {
  ArrowRight,
  Bug,
  Clock3,
  Code2,
  Plus,
  Radio,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Avatar, Badge, Surface } from "../../components/ui/Surface";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/shared/EmptyState";
import { PageHeader } from "../../components/shared/PageHeader";
import { leaderboardPreview } from "./mockData";
import { api, type RoomSummary } from "../../lib/api";
import { useAuth } from "../../providers/useAuth";

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [joinCode, setJoinCode] = useState("");

  const loadRooms = useCallback(async () => {
    setIsLoadingRooms(true);
    try {
      const result = await api.listRooms();
      setRooms(result.rooms);
      setNotice("");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Unable to load rooms.",
      );
    } finally {
      setIsLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  async function createRoom() {
    setNotice("");
    setIsCreatingRoom(true);
    try {
      const { room } = await api.createRoom({
        title: "New Room",
        language: "javascript",
        ownerName: user?.displayName,
      });
      setRooms((currentRooms) => [
        room,
        ...currentRooms.filter((currentRoom) => currentRoom.roomId !== room.roomId),
      ]);
      navigate(`/room/${encodeURIComponent(room.roomId)}`);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Unable to create room.",
      );
    } finally {
      setIsCreatingRoom(false);
    }
  }

  function joinRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = joinCode.trim();
    if (!value) {
      setNotice("Enter a room ID or paste an invite link.");
      return;
    }

    let targetRoomId = value;
    try {
      const url = new URL(
        value.startsWith("http") ? value : `https://syncode.invalid/${value}`,
      );
      targetRoomId =
        url.searchParams.get("room") ??
        url.pathname.split("/").filter(Boolean).at(-1) ??
        value;
    } catch {
      targetRoomId = value;
    }
    navigate(`/room/${encodeURIComponent(targetRoomId.toLowerCase())}`);
  }

  return (
    <div className="dashboard-page page-content">
      <PageHeader
        eyebrow="YOUR WORKSPACE"
        title="A good day to solve something."
        description="Your space for the problems worth thinking through together."
        action={
          <Button size="md" onClick={() => void createRoom()} disabled={isCreatingRoom}>
            <Plus size={17} /> {isCreatingRoom ? "Creating…" : "Create a room"}
          </Button>
        }
      />
      {notice && (
        <p className="action-notice" role="alert">
          {notice}
        </p>
      )}

      <section className="dashboard-welcome">
        <div className="dashboard-welcome__copy">
          <span className="dashboard-welcome__icon">
            <Code2 size={17} />
          </span>
          <div>
            <p className="eyebrow">YOUR NEXT GOOD SESSION</p>
            <h2>Bring a bug. Leave with a better question.</h2>
            <p>Start a shared room and invite someone into the problem.</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => void createRoom()}
            disabled={isCreatingRoom}
          >
            Start a room <ArrowRight size={15} />
          </Button>
        </div>
        <div className="welcome-code" aria-hidden="true">
          <span>
            <i /> function findTheBug() {"{"}
          </span>
          <span className="welcome-code__indent">
            console.log(<em>"think together"</em>);
          </span>
          <span>{"}"}</span>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="dashboard-main-column">
          <Surface as="section" className="dashboard-panel rooms-panel">
            <div className="panel-heading">
              <div>
                <h2>Recent rooms</h2>
                <p>Pick up where your team left off.</p>
              </div>
              <Badge>{rooms.length} {rooms.length === 1 ? "room" : "rooms"}</Badge>
            </div>
            {isLoadingRooms ? (
              <p className="action-notice" role="status">Loading rooms…</p>
            ) : rooms.length === 0 ? (
              <EmptyState
                icon={<Code2 size={20} />}
                title="Your next room starts here"
                description="No rooms yet. Create one when you’re ready to work through a problem together."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void createRoom()}
                    disabled={isCreatingRoom}
                  >
                    <Plus size={15} /> Create a room
                  </Button>
                }
              />
            ) : (
              <div className="room-list">
                {rooms.map((room) => (
                  <article className="room-list__item" key={room.roomId}>
                    <div>
                      <h3>{room.title}</h3>
                      <p>
                        {room.ownerName} · {room.language} ·{" "}
                        {room.participantCount}{" "}
                        {room.participantCount === 1 ? "person" : "people"}
                      </p>
                    </div>
                    <code>{room.roomId}</code>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        navigate(`/room/${encodeURIComponent(room.roomId)}`)
                      }
                    >
                      Open <ArrowRight size={14} />
                    </Button>
                  </article>
                ))}
              </div>
            )}
          </Surface>

          <Surface as="section" className="dashboard-panel join-panel">
            <div className="join-panel__icon">
              <Radio size={18} />
            </div>
            <div className="join-panel__copy">
              <h2>Have an invite?</h2>
              <p>Enter a room code or paste an invite URL to join.</p>
            </div>
            <form className="join-inline-form" onSubmit={joinRoom}>
              <input
                className="field__input"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value)}
                placeholder="Room ID or invitation URL"
                aria-label="Room ID or invitation URL"
              />
              <Button variant="outline" size="sm" type="submit">
                Join <ArrowRight size={14} />
              </Button>
            </form>
          </Surface>

          <Surface as="section" className="dashboard-panel activity-panel">
            <div className="panel-heading">
              <div>
                <h2>Recent activity</h2>
                <p>A little history goes a long way.</p>
              </div>
              <Clock3 size={16} className="panel-heading__icon" />
            </div>
            <EmptyState
              icon={<Clock3 size={19} />}
              title="Nothing on the board yet"
              description="Your shared sessions and milestones will show up here."
            />
          </Surface>
        </section>

        <aside className="dashboard-side-column">
          <Surface as="section" className="dashboard-panel prediction-panel">
            <div className="panel-heading">
              <div>
                <span className="panel-kicker">
                  <Bug size={13} /> THE THINKING GAME
                </span>
                <h2>Bug Prediction</h2>
              </div>
              <span className="prediction-mark">
                <Bug size={17} />
              </span>
            </div>
            <p className="prediction-panel__description">
              Call the failing test before the code runs. Compare instincts,
              sharpen your edge.
            </p>
            <div className="prediction-panel__stats">
              <span>
                <strong>01</strong>
                <small>challenge</small>
              </span>
              <span>
                <strong>0</strong>
                <small>your points</small>
              </span>
            </div>
            <div
              className="disabled-feature"
              aria-label="Challenges coming in a later phase"
            >
              <span>Challenges are coming in a later phase</span>
              <span className="disabled-feature__arrow">
                <ArrowRight size={14} />
              </span>
            </div>
          </Surface>

          <Surface as="section" className="dashboard-panel leaderboard-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">A LITTLE FRIENDLY RIVALRY</p>
                <h2>Leaderboard</h2>
              </div>
              <span className="leaderboard-preview-tag">SAMPLE</span>
            </div>
            <p className="leaderboard-note">Illustrative preview data</p>
            <div className="leaderboard-list">
              {leaderboardPreview.map((entry) => (
                <div className="leaderboard-row" key={entry.rank}>
                  <span className="leaderboard-row__rank">
                    {String(entry.rank).padStart(2, "0")}
                  </span>
                  <Avatar
                    initials={entry.initials}
                    className={`avatar--${entry.tone}`}
                  />
                  <span className="leaderboard-row__name">{entry.name}</span>
                  <strong>
                    {entry.points}
                    <small> pts</small>
                  </strong>
                </div>
              ))}
            </div>
            <div className="leaderboard-footer">
              <Users size={14} /> Scores update when challenges are live.
            </div>
          </Surface>

          <div className="dashboard-aside-note">
            <span className="aside-note-icon">
              <Code2 size={15} />
            </span>
            <span>Made for people who enjoy figuring it out.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
