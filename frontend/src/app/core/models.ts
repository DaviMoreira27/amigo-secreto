export interface Me {
  id: string;
  email: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  giftLimitCents: number;
  eventDate: string | null;
  status: 'drawn';
  inviteToken: string;
  participantCount: number;
  accessedCount: number;
  createdAt: string;
}

export interface GroupParticipant {
  id: string;
  name: string;
  hasPin: boolean;
  firstAccessAt: string | null;
  wishCount: number;
}

export interface GroupDetail extends GroupSummary {
  participants: GroupParticipant[];
}

export interface Wish {
  position: 1 | 2 | 3;
  description: string;
  link: string | null;
}

export interface PublicGroup {
  groupName: string;
  giftLimitCents: number;
  eventDate: string | null;
  participants: { id: string; name: string; hasPin: boolean }[];
}

export interface ParticipantView {
  me: { id: string; name: string };
  myWishes: Wish[];
  receiver: { id: string; name: string; wishes: Wish[] };
  groupName: string;
  giftLimitCents: number;
  eventDate: string | null;
}
