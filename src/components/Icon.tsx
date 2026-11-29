import {
  Activity01Icon, AiBrain01Icon, Alert02Icon, Analytics01Icon, BalanceScaleIcon, BubbleChatIcon, Camera01Icon, ClipboardIcon, Clock01Icon,
  CrownIcon, IdentificationIcon, Key01Icon, Location01Icon, Login01Icon, MapsLocation01Icon, PackageIcon, Search01Icon, Shield01Icon,
  SparklesIcon, Target02Icon, UserAdd01Icon, UserCheck01Icon, UserCircleIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { cn } from '@/shadcn/utils';

const ICONS = {
  activity: Activity01Icon, ai: AiBrain01Icon, alert: Alert02Icon, chart: Analytics01Icon, scale: BalanceScaleIcon, chat: BubbleChatIcon,
  camera: Camera01Icon, clipboard: ClipboardIcon, clock: Clock01Icon, crown: CrownIcon, id: IdentificationIcon, key: Key01Icon,
  pin: Location01Icon, signIn: Login01Icon, map: MapsLocation01Icon, box: PackageIcon, search: Search01Icon, shield: Shield01Icon,
  sparkles: SparklesIcon, target: Target02Icon, userAdd: UserAdd01Icon, handover: UserCheck01Icon, user: UserCircleIcon,
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return <HugeiconsIcon icon={ICONS[name]} size={size} strokeWidth={1.8} className={cn('shrink-0', className)} />;
}
