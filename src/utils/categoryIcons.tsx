import React from 'react';
import {
  Headphones,
  Speaker,
  Zap,
  BatteryCharging,
  Watch,
  Gamepad2,
  Lightbulb,
  Smartphone,
  Laptop,
  Mic,
  Cable,
  Camera,
  Sparkles,
  Package,
  Tag,
} from 'lucide-react';

export interface VectorIconPreset {
  key: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
}

export const VECTOR_CATEGORY_ICONS: VectorIconPreset[] = [
  { key: 'vec:headphones', label: 'Auriculares', Icon: Headphones },
  { key: 'vec:speaker', label: 'Parlantes', Icon: Speaker },
  { key: 'vec:zap', label: 'Cargadores', Icon: Zap },
  { key: 'vec:cable', label: 'Cables', Icon: Cable },
  { key: 'vec:battery', label: 'Baterías', Icon: BatteryCharging },
  { key: 'vec:watch', label: 'Relojes', Icon: Watch },
  { key: 'vec:gamepad', label: 'Gaming', Icon: Gamepad2 },
  { key: 'vec:lightbulb', label: 'Iluminación', Icon: Lightbulb },
  { key: 'vec:smartphone', label: 'Celulares', Icon: Smartphone },
  { key: 'vec:laptop', label: 'PC / Mouse', Icon: Laptop },
  { key: 'vec:mic', label: 'Micrófonos', Icon: Mic },
  { key: 'vec:camera', label: 'Cámaras', Icon: Camera },
  { key: 'vec:sparkles', label: 'Fiestas', Icon: Sparkles },
  { key: 'vec:tag', label: 'Accesorios', Icon: Tag },
  { key: 'vec:package', label: 'General', Icon: Package },
];

const LEGACY_EMOJI_MAP: Record<string, React.FC<{ className?: string }>> = {
  '🎧': Headphones,
  '🔊': Speaker,
  '⚡': Zap,
  '🔌': Cable,
  '🔋': BatteryCharging,
  '⌚': Watch,
  '🎮': Gamepad2,
  '💡': Lightbulb,
  '📱': Smartphone,
  '🖥️': Laptop,
  '🎤': Mic,
  '📷': Camera,
  '✨': Sparkles,
  '🏷️': Tag,
  '📦': Package,
};

export const CategoryVectorIcon: React.FC<{ icon?: string; className?: string }> = ({
  icon,
  className = 'w-5 h-5',
}) => {
  if (icon) {
    const preset = VECTOR_CATEGORY_ICONS.find((p) => p.key === icon);
    if (preset) {
      const { Icon } = preset;
      return <Icon className={className} />;
    }
    const legacy = LEGACY_EMOJI_MAP[icon];
    if (legacy) {
      const Icon = legacy;
      return <Icon className={className} />;
    }
  }
  return <Package className={className} />;
};
