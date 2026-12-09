'use client';

import { useThemeSystem } from '@/components/context/ThemeSystemContext';
import { THEME_PRESETS } from '@/config/theme-presets';
import type { ThemePresetId } from '@/types/theme';
import {
  Button,
  Dropdown as HeroUIDropdown,
  DropdownItem,
  DropdownMenu,
  DropdownSection,
  DropdownTrigger,
} from '@heroui/react';
import { motion } from 'framer-motion';
import { Check, Monitor, Moon, Palette, Sliders, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';

const mode = {
  light: {
    icon: <Sun size={18} />,
    navIcon: <Sun size={22} />,
    text: 'mode.light',
  },
  dark: {
    icon: <Moon size={18} />,
    navIcon: <Moon size={22} />,
    text: 'mode.dark',
  },
  system: {
    icon: <Monitor size={18} />,
    navIcon: <Monitor size={22} />,
    text: 'mode.system',
  },
};

const QUICK_PRESET_IDS: readonly ThemePresetId[] = [
  'default',
  'md3',
  'catppuccin',
  'dracula',
  'everforest',
  'gruvbox-material',
  'nord',
  'tokyo-night',
  'vesper',
];

const subscribeNoop = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

export const ThemeSwitch = ({
  radius,
}: {
  radius?: 'none' | 'full' | 'sm' | 'md' | 'lg' | undefined;
}) => {
  const t = useTranslations();
  const { theme, setTheme } = useTheme();
  const { config, isAdminAuthenticated, setPreset, openPlayground } = useThemeSystem();
  const mounted = useSyncExternalStore(subscribeNoop, getClientMounted, getServerMounted);

  const currentTheme = (theme as keyof typeof mode) || 'system';
  const themeIcon = mode[currentTheme]?.navIcon || mode.system.navIcon;
  const quickPresets = THEME_PRESETS.filter(preset => QUICK_PRESET_IDS.includes(preset.id));

  if (!mounted) {
    return (
      <Button
        isIconOnly
        variant="light"
        radius={radius}
        className="text-default-500"
        aria-label={t('theme.switchLabel')}
      >
        <Monitor size={22} />
      </Button>
    );
  }

  return (
    <HeroUIDropdown aria-label={t('theme.switchLabel')}>
      <DropdownTrigger>
        <Button
          isIconOnly
          variant="light"
          radius={radius}
          className="text-default-500"
          aria-label={t('theme.switchLabel')}
        >
          {currentTheme === 'system' ? (
            <div key={currentTheme}>{themeIcon}</div>
          ) : (
            <motion.div
              key={currentTheme}
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              {themeIcon}
            </motion.div>
          )}
        </Button>
      </DropdownTrigger>

      {isAdminAuthenticated ? (
        <DropdownMenu aria-label={t('theme.switchLabel')} variant="faded" className="w-56">
          <DropdownSection title={t('theme.colorMode')} showDivider>
            {Object.entries(mode).map(([key, value]) => (
              <DropdownItem
                key={key}
                startContent={value.icon}
                endContent={
                  currentTheme === key ? <Check size={15} className="text-primary" /> : null
                }
                onPress={() => setTheme(key)}
              >
                {t(value.text)}
              </DropdownItem>
            ))}
          </DropdownSection>

          <DropdownSection title={t('theme.quickPresets')} showDivider>
            {quickPresets.map(preset => (
              <DropdownItem
                key={`preset-${preset.id}`}
                startContent={<Palette size={15} className="text-default-500" />}
                endContent={
                  config.preset === preset.id ? <Check size={15} className="text-primary" /> : null
                }
                onPress={() => setPreset(preset.id)}
              >
                {preset.name}
              </DropdownItem>
            ))}
          </DropdownSection>

          <DropdownSection>
            <DropdownItem
              key="open-playground"
              color="primary"
              startContent={<Sliders size={16} />}
              onPress={() => openPlayground('presets')}
            >
              {t('playground.openAction')}
            </DropdownItem>
          </DropdownSection>
        </DropdownMenu>
      ) : (
        <DropdownMenu aria-label={t('theme.switchLabel')} variant="faded" className="w-44">
          {Object.entries(mode).map(([key, value]) => (
            <DropdownItem
              key={key}
              startContent={value.icon}
              endContent={
                currentTheme === key ? <Check size={15} className="text-primary" /> : null
              }
              onPress={() => setTheme(key)}
            >
              {t(value.text)}
            </DropdownItem>
          ))}
        </DropdownMenu>
      )}
    </HeroUIDropdown>
  );
};
