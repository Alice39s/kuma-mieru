'use client';

import {
  Button,
  Navbar as HeroUINavbar,
  Input,
  Kbd,
  Link,
  NavbarBrand,
  NavbarContent,
  NavbarItem,
  NavbarMenu,
  NavbarMenuToggle,
} from '@heroui/react';
import { link as linkStyles } from '@heroui/theme';
import clsx from 'clsx';
import Image from 'next/image';
import NextLink from 'next/link';
import { useCallback, useEffect, useRef } from 'react';

import { GithubIcon, SearchIcon } from '@/components/basic/icons';
import { ThemeSwitch } from '@/components/basic/theme-switch';
import { getPageIcon, kumaIcon } from '@/utils/kuma-icon';
import { motion } from 'framer-motion';
import { Lock, Menu, Palette, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useNodeSearch } from '../context/NodeSearchContext';
import { usePageConfig } from '../context/PageConfigContext';
import { useThemeSystem } from '../context/ThemeSystemContext';
import { useClientSnapshot } from '../utils/client-snapshot';
import { useConfig } from '../utils/swr';
import { I18NSwitch } from './i18n-switch';

export const Navbar = () => {
  const t = useTranslations();
  const { inputValue, setInputValue, clearSearch, isFiltering } = useNodeSearch();
  const {
    togglePlayground,
    isPlaygroundOpen,
    isAdminEnabled,
    isAdminAuthenticated,
    isDemoMode,
    canCustomizeTheme,
  } = useThemeSystem();
  const hasThemeControl = isAdminEnabled || isDemoMode;
  const themeControlLabel = isAdminAuthenticated
    ? t('playground.openAction')
    : isDemoMode
      ? t('playground.demo.entry')
      : t('playground.admin.unlockEntry');
  const inputRef = useRef<HTMLInputElement>(null);
  const usesCommand = useClientSnapshot(() => /Mac|iPhone|iPad/.test(navigator.platform), false);

  // shortcut key (Command+K or Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const pageConfig = usePageConfig();
  const { config: globalConfig } = useConfig();
  const showEditPage = pageConfig.isEditThisPage;

  const resolvedTitle = globalConfig?.config.title || pageConfig.siteMeta.title;

  const homeHref = pageConfig.pageId === pageConfig.defaultPageId ? '/' : `/${pageConfig.pageId}`;

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setInputValue(e.target.value);
    },
    [setInputValue]
  );

  const handleCompositionEnd = useCallback(
    (e: React.CompositionEvent<HTMLInputElement>) => {
      setInputValue((e.target as HTMLInputElement).value);
    },
    [setInputValue]
  );

  const handleClearSearch = useCallback(() => {
    clearSearch();
    inputRef.current?.focus();
  }, [clearSearch]);

  const searchInput = (
    <div className="relative">
      <Input
        aria-label={t('navbar.search')}
        classNames={{
          inputWrapper: 'bg-default-100',
          input: 'text-base pointer-fine:text-sm',
        }}
        endContent={
          !isFiltering && (
            <Kbd className="hidden shrink-0 lg:inline-flex">{usesCommand ? '⌘ K' : 'Ctrl K'}</Kbd>
          )
        }
        ref={inputRef}
        value={inputValue}
        onChange={handleSearchChange}
        onCompositionEnd={handleCompositionEnd}
        isClearable={isFiltering}
        onClear={isFiltering ? handleClearSearch : undefined}
        labelPlacement="outside"
        placeholder={t('node.search')}
        startContent={
          <SearchIcon className="text-base text-default-400 pointer-events-none shrink-0" />
        }
        type="search"
      />
    </div>
  );

  const starButton = (
    <Button
      isExternal
      as={Link}
      className="km-star-btn text-sm font-normal text-default-600 bg-default-100"
      href="https://github.com/Alice39s/kuma-mieru"
      startContent={<GithubIcon />}
      variant="flat"
    >
      Star on GitHub
    </Button>
  );

  const icon = getPageIcon(pageConfig.pageId, pageConfig.siteMeta.icon);
  const navItems = [
    {
      label: 'page.main',
      href: '/',
      external: false,
    },
    ...(showEditPage
      ? [
          {
            label: 'page.edit',
            href: `/api/manage-status-page?pageId=${encodeURIComponent(pageConfig.pageId)}`,
            external: true,
          },
        ]
      : []),
  ];

  return (
    <HeroUINavbar
      maxWidth="xl"
      position="static"
      classNames={{ wrapper: 'max-sm:px-3 max-sm:gap-2' }}
    >
      <NavbarContent className="min-w-0 flex-1" justify="start">
        <NavbarBrand className="km-nav-brand min-w-0 max-w-fit">
          <NextLink
            className="group flex min-w-0 items-center gap-2"
            href={homeHref}
            title={resolvedTitle}
          >
            <Image
              src={icon}
              unoptimized
              alt=""
              width={36}
              height={36}
              className={
                icon === kumaIcon('brand')
                  ? 'shrink-0 motion-safe:transition-transform motion-safe:group-hover:-rotate-6'
                  : 'shrink-0'
              }
            />
            <p className="truncate font-bold text-inherit">{resolvedTitle}</p>
          </NextLink>
        </NavbarBrand>
        {navItems.map((item, index) => {
          const targetHref = item.href === '/' ? homeHref : item.href;
          return (
            <NavbarItem key={item.href} className={clsx('hidden lg:flex', index === 0 && 'ms-2')}>
              <NextLink
                className={clsx(
                  linkStyles({ color: 'foreground' }),
                  'data-[active=true]:text-primary data-[active=true]:font-medium'
                )}
                color="foreground"
                href={targetHref}
                target={item.external ? '_blank' : '_self'}
              >
                {t(item.label)}
              </NextLink>
            </NavbarItem>
          );
        })}
      </NavbarContent>

      <NavbarContent className="km-nav-tray hidden sm:flex flex-none" justify="end">
        {hasThemeControl ? (
          <NavbarItem>
            <Button
              isIconOnly
              variant={isPlaygroundOpen ? 'flat' : 'light'}
              color={isPlaygroundOpen || isAdminAuthenticated ? 'primary' : 'default'}
              className={
                isPlaygroundOpen || isAdminAuthenticated ? 'relative' : 'relative text-default-500'
              }
              aria-label={themeControlLabel}
              title={themeControlLabel}
              onPress={togglePlayground}
            >
              {canCustomizeTheme ? (
                <>
                  <Palette size={20} />
                  {isAdminAuthenticated ? (
                    <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-success" />
                  ) : null}
                </>
              ) : (
                <Lock size={18} />
              )}
            </Button>
          </NavbarItem>
        ) : null}
        <NavbarItem>
          <ThemeSwitch />
        </NavbarItem>
        <NavbarItem>
          <I18NSwitch />
        </NavbarItem>
        <NavbarItem className="hidden lg:block">
          <div className="flex flex-col">{searchInput}</div>
        </NavbarItem>
        <NavbarItem className="hidden sm:block">
          {pageConfig.isShowStarButton && starButton}
        </NavbarItem>
      </NavbarContent>

      {/* 移动端 */}
      <NavbarContent className="sm:hidden flex-none gap-1" justify="end">
        <NavbarItem className="max-[20rem]:hidden">
          <ThemeSwitch />
        </NavbarItem>
        <NavbarItem className="max-[20rem]:hidden">
          <I18NSwitch />
        </NavbarItem>
        <NavbarItem>
          <NavbarMenuToggle
            icon={isOpen => (
              <motion.div
                variants={{
                  closed: { rotate: 0, opacity: 1 },
                  open: { rotate: 90, opacity: 1 },
                }}
                animate={isOpen ? 'open' : 'closed'}
                transition={{ duration: 0.3 }}
                className="text-default-500"
              >
                {isOpen ? <X width={24} /> : <Menu size={24} />}
              </motion.div>
            )}
          />
        </NavbarItem>
      </NavbarContent>

      <NavbarMenu className="z-60">
        <div className="hidden max-[20rem]:flex gap-2">
          <ThemeSwitch />
          <I18NSwitch />
        </div>
        {pageConfig.isShowStarButton && starButton}
        {hasThemeControl ? (
          <Button
            variant="flat"
            color={isAdminAuthenticated ? 'primary' : 'default'}
            startContent={canCustomizeTheme ? <Palette size={16} /> : <Lock size={16} />}
            onPress={togglePlayground}
          >
            {themeControlLabel}
          </Button>
        ) : null}
        <div className="flex flex-col gap-4">{searchInput}</div>
        <div className="mx-4 mt-4 flex flex-col gap-2" aria-label={t('navbar.mobileNav')}>
          {navItems.map((item, index) => {
            const targetHref = item.href === '/' ? homeHref : item.href;

            return (
              <Link
                key={`${item.href}-${index}`}
                color={item.external ? 'danger' : 'foreground'}
                href={targetHref}
                target={item.external ? '_blank' : '_self'}
                size="lg"
              >
                {t(item.label)}
              </Link>
            );
          })}
        </div>
      </NavbarMenu>
    </HeroUINavbar>
  );
};
