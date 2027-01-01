import React, { useState } from 'react';
import { Check, Copy, Lock, LogOut, Navigation, Send, ShieldCheck, UserMinus, UserPlus, Users, X } from 'lucide-react';
import type { ConvoyChatMessage, ConvoyInvite, InviteKind, PlayerProfile } from '../shared/types';
import { VEHICLE_SPECS } from '../game/constants';

interface ConvoyDrawerProps {
  open: boolean;
  onClose: () => void;
  selfId: string;
  selfCode: string;
  isDriving: boolean;
  onlinePlayers: PlayerProfile[];
  convoyMembers: PlayerProfile[];
  pendingInvites: ConvoyInvite[];
  chatMessages: ConvoyChatMessage[];
  allowRequests: boolean;
  onToggleAllowRequests: () => void;
  onSendInvite: (params: { targetId?: string; targetCode?: string; kind: InviteKind }) => void;
  onRespondInvite: (inviteId: string, accept: boolean) => void;
  onLeaveConvoy: () => void;
  onKickMember: (targetId: string) => void;
  onSendChat: (text: string) => void;
  onTeleportToMember: (id: string) => void;
}

export const ConvoyDrawer: React.FC<ConvoyDrawerProps> = ({
  open,
  onClose,
  selfId,
  selfCode,
  isDriving,
  onlinePlayers,
  convoyMembers,
  pendingInvites,
  chatMessages,
  allowRequests,
  onToggleAllowRequests,
  onSendInvite,
  onRespondInvite,
  onLeaveConvoy,
  onKickMember,
  onSendChat,
  onTeleportToMember,
}) => {
  const [tab, setTab] = useState<'players' | 'convoy' | 'chat'>('players');
  const [codeInput, setCodeInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const isHost = convoyMembers.find((m) => m.id === selfId)?.isHost ?? true;
  const othersOnline = onlinePlayers.filter((p) => p.id !== selfId);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(selfCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const submitCode = (kind: InviteKind) => {
    if (!codeInput.trim()) return;
    onSendInvite({ targetCode: codeInput.trim(), kind });
    setCodeInput('');
  };

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full max-w-sm bg-[#0d0e13]/[0.96] border-l border-white/12 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-lg font-bold tracking-wide text-[#f3efe8]">Convoi Privé</h2>
          <p className="text-xs text-[#9c9992] mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-[#e59a38]" />
            Accès sur invitation validée uniquement
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-2 text-[#a8a49c] hover:text-white transition-colors"
          aria-label="Fermer le panneau convoi"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Private session code card */}
      <div className="px-5 py-3.5 border-b border-white/10 bg-[#14161d]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] text-[#9c9992]">Votre code de session privée</div>
            <div className="font-mono text-lg font-bold tracking-wider text-[#e59a38] tabular-nums">
              {selfCode || 'OZ-····'}
            </div>
          </div>
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/8 hover:bg-white/14 text-[#f3efe8] border border-white/12 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copié' : 'Copier'}
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="text-[#c5c0b8] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#e59a38]" />
            Recevoir des demandes de convoi
          </span>
          <button
            onClick={onToggleAllowRequests}
            className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
              allowRequests
                ? 'bg-[#e59a38]/20 text-[#f3c47f] border-[#e59a38]/50'
                : 'bg-white/5 text-[#9c9992] border-white/12'
            }`}
          >
            {allowRequests ? 'Autorisées' : 'Fermées'}
          </button>
        </div>
      </div>

      {/* Pending Invitations / Requests Queue */}
      {pendingInvites.length > 0 && (
        <div className="px-5 py-3 border-b border-[#e59a38]/30 bg-[#211911]">
          <div className="text-xs font-semibold text-[#f3c47f] mb-2">
            Demandes en attente ({pendingInvites.length})
          </div>
          <div className="space-y-2.5">
            {pendingInvites.map((inv) => (
              <div key={inv.id} className="p-2.5 bg-[#0e0f14] border border-white/10">
                <div className="text-xs font-semibold text-[#f3efe8]">{inv.fromName}</div>
                <div className="text-[11px] text-[#a8a49c] mt-0.5">
                  {inv.kind === 'invite'
                    ? 'Vous invite à rejoindre son convoi'
                    : 'Demande à rejoindre votre session privée'}{' '}
                  · {inv.fromCode}
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    onClick={() => onRespondInvite(inv.id, true)}
                    className="flex-1 py-1.5 text-xs font-semibold bg-[#e59a38] hover:bg-[#f0a947] text-[#0d0e13] transition-colors"
                  >
                    Accepter
                  </button>
                  <button
                    onClick={() => onRespondInvite(inv.id, false)}
                    className="flex-1 py-1.5 text-xs font-semibold bg-white/8 hover:bg-white/14 text-[#e2ddd4] border border-white/10 transition-colors"
                  >
                    Refuser
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-white/10 text-xs font-semibold">
        <button
          onClick={() => setTab('players')}
          className={`flex-1 py-2.5 transition-colors border-b-2 ${
            tab === 'players' ? 'border-[#e59a38] text-[#f3efe8]' : 'border-transparent text-[#8f8c85] hover:text-white'
          }`}
        >
          En ligne ({othersOnline.length})
        </button>
        <button
          onClick={() => setTab('convoy')}
          className={`flex-1 py-2.5 transition-colors border-b-2 ${
            tab === 'convoy' ? 'border-[#e59a38] text-[#f3efe8]' : 'border-transparent text-[#8f8c85] hover:text-white'
          }`}
        >
          Mon convoi ({convoyMembers.length})
        </button>
        <button
          onClick={() => setTab('chat')}
          className={`flex-1 py-2.5 transition-colors border-b-2 ${
            tab === 'chat' ? 'border-[#e59a38] text-[#f3efe8]' : 'border-transparent text-[#8f8c85] hover:text-white'
          }`}
        >
          Discussion
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto oz-scroll px-5 py-4 space-y-4">
        {tab === 'players' && (
          <>
            <div>
              <label className="block text-[11px] text-[#9c9992] mb-1.5">
                Inviter ou demander par code privé
              </label>
              <div className="flex gap-2">
                <input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="OZ-1234"
                  className="flex-1 bg-[#161820] border border-white/14 px-3 py-2 text-xs font-mono text-white placeholder-[#6b6d75] focus:outline-none focus:border-[#e59a38]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button
                  onClick={() => submitCode('invite')}
                  className="py-1.5 text-xs font-semibold bg-[#e59a38] hover:bg-[#f0a947] text-[#0d0e13] transition-colors whitespace-nowrap"
                >
                  Inviter
                </button>
                <button
                  onClick={() => submitCode('request')}
                  className="py-1.5 text-xs font-semibold bg-white/8 hover:bg-white/14 text-[#f3efe8] border border-white/12 transition-colors whitespace-nowrap"
                >
                  Demander
                </button>
              </div>
            </div>

            <div className="border-t border-white/10 pt-3">
              <div className="text-[11px] text-[#9c9992] mb-2">
                Pilotes connectés · Rejoindre nécessite validation
              </div>
              {othersOnline.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8f8c85]">
                  <Users className="w-6 h-6 mx-auto mb-2 opacity-40" />
                  Aucun autre pilote connecté pour le moment.
                  <br />
                  Ouvrez un second onglet pour tester le convoi en direct !
                </div>
              ) : (
                <div className="space-y-2">
                  {othersOnline.map((p) => {
                    const inSameConvoy = convoyMembers.some((m) => m.id === p.id);
                    const vName = VEHICLE_SPECS[p.vehicle.vehicleId]?.name ?? p.vehicle.vehicleId;
                    return (
                      <div key={p.id} className="p-3 bg-[#14161d] border border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#f3efe8] truncate">{p.name}</div>
                            <div className="text-[11px] text-[#9c9992] truncate">
                              {p.code} · {vName}
                            </div>
                          </div>
                          <span className="text-[11px] text-[#c7c2b9] whitespace-nowrap">
                            {p.status === 'driving' ? 'En route' : 'Garage'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#7c7f87] mt-1 truncate">
                          {p.zone} · Convoi {p.convoyCount}
                        </div>
                        {!inSameConvoy ? (
                          <div className="flex gap-2 mt-2.5">
                            <button
                              onClick={() => onSendInvite({ targetId: p.id, kind: 'invite' })}
                              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold bg-[#e59a38] hover:bg-[#f0a947] text-[#0d0e13] transition-colors"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Inviter
                            </button>
                            <button
                              onClick={() => onSendInvite({ targetId: p.id, kind: 'request' })}
                              disabled={!p.allowRequests}
                              className="flex-1 py-1.5 text-xs font-semibold bg-white/8 hover:bg-white/14 disabled:opacity-40 text-[#f3efe8] border border-white/12 transition-colors"
                            >
                              Demander
                            </button>
                          </div>
                        ) : (
                          <div className="mt-2 text-[11px] font-semibold text-[#e59a38]">
                            Dans votre convoi actif
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'convoy' && (
          <div className="space-y-3">
            {convoyMembers.map((m) => {
              const vName = VEHICLE_SPECS[m.vehicle.vehicleId]?.name ?? m.vehicle.vehicleId;
              const isSelf = m.id === selfId;
              return (
                <div key={m.id} className="p-3 bg-[#14161d] border border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#f3efe8] truncate">
                        {m.name} {isSelf ? '(Vous)' : ''}
                      </div>
                      <div className="text-[11px] text-[#9c9992] truncate">
                        {m.isHost ? 'Chef de convoi' : 'Membre'} · {vName}
                      </div>
                    </div>
                    <span
                      className="w-3.5 h-3.5 border border-white/20 shrink-0"
                      style={{ backgroundColor: m.vehicle.paintColor }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="text-[11px] text-[#7c7f87] mt-1">{m.zone}</div>
                  {!isSelf && (
                    <div className="flex gap-2 mt-2.5">
                      {isDriving && (
                        <button
                          onClick={() => onTeleportToMember(m.id)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/16 text-[#f3efe8] border border-white/12 transition-colors"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          Rejoindre sur la route
                        </button>
                      )}
                      {isHost && (
                        <button
                          onClick={() => onKickMember(m.id)}
                          className="px-2.5 py-1.5 text-xs bg-red-950/60 hover:bg-red-900/60 text-red-200 border border-red-400/30 transition-colors"
                          title="Retirer du convoi"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {convoyMembers.length > 1 && (
              <button
                onClick={onLeaveConvoy}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-xs font-semibold bg-white/6 hover:bg-red-950/60 text-[#e2ddd4] hover:text-red-200 border border-white/12 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Quitter le convoi (session privée)
              </button>
            )}
          </div>
        )}

        {tab === 'chat' && (
          <div className="flex flex-col h-full min-h-[260px]">
            <div className="flex-1 space-y-2.5 mb-3">
              {chatMessages.length === 0 ? (
                <div className="text-xs text-[#8f8c85] py-8 text-center">
                  Aucun message dans le convoi.
                  <br />
                  Donnez un point de rendez-vous à la Kasbah !
                </div>
              ) : (
                chatMessages.map((c) => (
                  <div key={c.id} className="text-xs">
                    <span className="font-semibold text-[#e59a38]">{c.senderName} : </span>
                    <span className="text-[#ece7de]">{c.text}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={submitChat} className="flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message au convoi..."
                className="flex-1 bg-[#161820] border border-white/14 px-3 py-2 text-xs text-white placeholder-[#6b6d75] focus:outline-none focus:border-[#e59a38]"
              />
              <button
                type="submit"
                className="px-3 py-2 bg-[#e59a38] hover:bg-[#f0a947] text-[#0d0e13] transition-colors"
                aria-label="Envoyer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
