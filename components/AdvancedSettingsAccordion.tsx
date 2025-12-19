"use client";

import { useEffect, useRef, useMemo } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  InformationCircleIcon,
  Settings01Icon,
  FlashIcon,
  GlobeIcon,
  ShieldKeyIcon,
  AiCloud01Icon,
} from "@hugeicons-pro/core-solid-rounded";
import {
  useAdvancedSettings,
  type SettingKey,
  type SettingHighlight,
  type AdvancedSettings,
} from "@/hooks/useAdvancedSettings";
import {
  SETTINGS_METADATA,
  SETTING_PRESETS,
  detectActivePreset,
  type PresetKey,
} from "@/lib/ai/settings-metadata";

interface AdvancedSettingsAccordionProps {
  highlight?: SettingHighlight | null;
  onHighlightClear?: () => void;
  forceOpen?: boolean;
  className?: string;
}

interface SettingComponentProps {
  settings: AdvancedSettings;
  updateSetting: (key: keyof AdvancedSettings, value: number) => void;
  highlight?: SettingHighlight | null;
  onHighlightClear?: () => void;
  highlightedRef: React.RefObject<HTMLDivElement | null>;
}

interface SliderSettingProps extends SettingComponentProps {
  settingKey: keyof AdvancedSettings;
  min: number;
  max: number;
  step: number;
  formatValue?: (v: number) => string;
}

interface SelectSettingProps extends SettingComponentProps {
  settingKey: keyof AdvancedSettings;
}

// Slider setting component - defined outside to avoid creating during render
function SliderSetting({
  settingKey,
  min,
  max,
  step,
  formatValue,
  settings,
  updateSetting,
  highlight,
  onHighlightClear,
  highlightedRef,
}: SliderSettingProps) {
  const meta = SETTINGS_METADATA[settingKey];
  const value = settings[settingKey] as number;
  const displayValue = formatValue ? formatValue(value) : String(value);
  const isHighlighted = highlight?.key === settingKey;

  return (
    <div
      ref={isHighlighted ? highlightedRef : undefined}
      className={cn(
        "transition-all duration-300 rounded-lg",
        isHighlighted &&
          "bg-amber-50 dark:bg-amber-950/30 ring-2 ring-amber-500 p-2 -mx-2",
      )}
    >
      <div className="grid w-full gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm">{meta.icon}</span>
            <Label htmlFor={settingKey} className="text-sm font-medium">
              {meta.label}
            </Label>
            <Tooltip>
              <TooltipTrigger className="text-muted-foreground hover:text-foreground transition-colors">
                <HugeiconsIcon
                  icon={InformationCircleIcon}
                  strokeWidth={2}
                  className="size-3.5"
                />
              </TooltipTrigger>
              <TooltipContent side="top" className="max-w-xs">
                <p className="font-semibold">{meta.label}</p>
                <p className="text-xs opacity-80 mt-1">{meta.helpText}</p>
                {meta.recommendedFor && (
                  <p className="text-xs text-amber-400 mt-2">
                    💡 Recommended for: {meta.recommendedFor}
                  </p>
                )}
              </TooltipContent>
            </Tooltip>
          </div>
          <span className="text-muted-foreground text-xs font-mono tabular-nums">
            {displayValue}
          </span>
        </div>
        <Slider
          id={settingKey}
          value={[value]}
          onValueChange={(v) =>
            updateSetting(settingKey, Array.isArray(v) ? v[0] : v)
          }
          min={min}
          max={max}
          step={step}
        />
        {(meta.lowLabel || meta.highLabel) && (
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>{meta.lowLabel}</span>
            <span>{meta.highLabel}</span>
          </div>
        )}
      </div>
      {isHighlighted && highlight?.message && (
        <p className="text-xs text-amber-600 dark:text-amber-400 mt-2 flex items-center gap-1">
          💡 {highlight.message}
          {highlight.suggestedValue !== undefined && (
            <button
              onClick={() => {
                updateSetting(settingKey, highlight.suggestedValue as number);
                onHighlightClear?.();
              }}
              className="ml-2 underline hover:no-underline"
            >
              Apply suggested value
            </button>
          )}
        </p>
      )}
    </div>
  );
}

// Select setting component - defined outside to avoid creating during render
function SelectSetting({
  settingKey,
  settings,
  updateSetting,
  highlight,
  onHighlightClear,
  highlightedRef,
}: SelectSettingProps) {
  const meta = SETTINGS_METADATA[settingKey];
  const value = settings[settingKey] as number;
  const options = meta.options || [];
  const isHighlighted = highlight?.key === settingKey;

  return (
    <div
      ref={isHighlighted ? highlightedRef : undefined}
      className={cn(
        "transition-all duration-300 rounded-lg",
        isHighlighted &&
          "bg-amber-50 dark:bg-amber-950/30 ring-2 ring-amber-500 p-2 -mx-2",
      )}
    >
      <div className="grid w-full gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-sm">{meta.icon}</span>
          <Label htmlFor={settingKey} className="text-sm font-medium">
            {meta.label}
          </Label>
          <Tooltip>
            <TooltipTrigger className="text-muted-foreground hover:text-foreground transition-colors">
              <HugeiconsIcon
                icon={InformationCircleIcon}
                strokeWidth={2}
                className="size-3.5"
              />
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-xs">
              <p className="font-semibold">{meta.label}</p>
              <p className="text-xs opacity-80 mt-1">{meta.helpText}</p>
              {meta.recommendedFor && (
                <p className="text-xs text-amber-400 mt-2">
                  💡 Recommended for: {meta.recommendedFor}
                </p>
              )}
            </TooltipContent>
          </Tooltip>
        </div>
        <Select
          value={String(value)}
          onValueChange={(v) => {
            if (v) updateSetting(settingKey, parseInt(v));
          }}
        >
          <SelectTrigger id={settingKey} className="h-9 rounded-lg">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((opt) => (
              <SelectItem key={opt.value} value={String(opt.value)}>
                <div className="flex items-center gap-2">
                  <span>{opt.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {opt.desc}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {isHighlighted && highlight?.message && (
        <p className="text-xs text-amber-600 dark:text-amber-400 mt-2 flex items-center gap-1">
          💡 {highlight.message}
          {highlight.suggestedValue !== undefined && (
            <button
              onClick={() => {
                updateSetting(settingKey, highlight.suggestedValue as number);
                onHighlightClear?.();
              }}
              className="ml-2 underline hover:no-underline"
            >
              Apply suggested value
            </button>
          )}
        </p>
      )}
    </div>
  );
}

export function AdvancedSettingsAccordion({
  highlight,
  onHighlightClear,
  forceOpen,
  className,
}: AdvancedSettingsAccordionProps) {
  const { settings, updateSetting, resetToDefaults, isLoaded } =
    useAdvancedSettings();

  const highlightedRef = useRef<HTMLDivElement>(null);

  // Detect active preset
  const activePreset = useMemo(() => detectActivePreset(settings), [settings]);

  // Apply preset
  const applyPreset = (presetKey: PresetKey) => {
    const preset = SETTING_PRESETS[presetKey];
    Object.entries(preset.values).forEach(([key, value]) => {
      updateSetting(key as SettingKey, value);
    });
  };

  // Scroll to highlighted setting when highlight changes
  useEffect(() => {
    if (highlight && highlightedRef.current) {
      setTimeout(() => {
        highlightedRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 300);
    }
  }, [highlight]);

  if (!isLoaded) {
    return null;
  }

  // Common props for setting components
  const settingProps = {
    settings,
    updateSetting,
    highlight,
    onHighlightClear,
    highlightedRef,
  };

  return (
    <Accordion
      type="multiple"
      className={cn("rounded-3xl border bg-card/50 shadow", className)}
      defaultValue={forceOpen ? ["advanced"] : undefined}
      value={forceOpen || highlight ? ["advanced"] : undefined}
    >
      <AccordionItem value="advanced" className="border-0">
        <AccordionTrigger className="px-6 hover:no-underline">
          <div className="flex items-center gap-2">
            <HugeiconsIcon
              icon={Settings01Icon}
              className="size-4 text-primary"
            />
            <span className="text-sm font-semibold">Advanced Settings</span>
            {highlight && (
              <span className="text-xs text-amber-600 dark:text-amber-400 animate-pulse">
                • Adjustment suggested
              </span>
            )}
          </div>
        </AccordionTrigger>
        <AccordionContent className="space-y-4 px-6 pb-6">
          {/* Preset Selector */}
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Quick presets</p>
            <div className="flex flex-wrap gap-2">
              {(
                Object.entries(SETTING_PRESETS) as [
                  PresetKey,
                  typeof SETTING_PRESETS.balanced,
                ][]
              ).map(([key, preset]) => (
                <Tooltip key={key}>
                  <TooltipTrigger
                    onClick={() => applyPreset(key)}
                    className={cn(
                      "inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 h-8 px-3 rounded-xl cursor-pointer",
                      activePreset === key
                        ? "bg-primary text-primary-foreground shadow hover:bg-primary/90"
                        : "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
                    )}
                  >
                    {preset.name}
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    <p className="text-xs">{preset.description}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>

          {/* Performance Settings */}
          <div className="rounded-xl bg-muted/30 p-3 border border-border/50 space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <HugeiconsIcon icon={FlashIcon} className="size-3.5" />
              Performance
            </h4>
            <SliderSetting
              {...settingProps}
              settingKey="timeoutMultiplier"
              min={1}
              max={3}
              step={0.5}
              formatValue={(v) => `${v}x`}
            />
            <SliderSetting
              {...settingProps}
              settingKey="maxOutputTokens"
              min={1000}
              max={4000}
              step={500}
            />
          </div>

          {/* Translation Settings */}
          <div className="rounded-xl bg-muted/30 p-3 border border-border/50 space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <HugeiconsIcon icon={GlobeIcon} className="size-3.5" />
              Translation
            </h4>
            <SliderSetting
              {...settingProps}
              settingKey="chunkSize"
              min={800}
              max={2000}
              step={200}
            />
            <SelectSetting {...settingProps} settingKey="concurrentRequests" />
          </div>

          {/* Reliability Settings */}
          <div className="rounded-xl bg-muted/30 p-3 border border-border/50 space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <HugeiconsIcon icon={ShieldKeyIcon} className="size-3.5" />
              Reliability
            </h4>
            <SelectSetting {...settingProps} settingKey="retryAttempts" />
            <SliderSetting
              {...settingProps}
              settingKey="failureThreshold"
              min={0.2}
              max={0.6}
              step={0.1}
              formatValue={(v) => `${Math.round(v * 100)}%`}
            />
          </div>

          {/* Model Behavior Settings */}
          <div className="rounded-xl bg-muted/30 p-3 border border-border/50 space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <HugeiconsIcon icon={AiCloud01Icon} className="size-3.5" />
              Model Behavior
            </h4>
            <div className="flex items-center justify-between">
              <div className="space-y-0.5 flex-1 mr-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm">
                    {SETTINGS_METADATA.forceAllFeatures.icon}
                  </span>
                  <Label className="text-sm font-medium">
                    {SETTINGS_METADATA.forceAllFeatures.label}
                  </Label>
                  <Tooltip>
                    <TooltipTrigger className="text-muted-foreground hover:text-foreground transition-colors">
                      <HugeiconsIcon
                        icon={InformationCircleIcon}
                        strokeWidth={2}
                        className="size-3.5"
                      />
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-xs">
                      <p className="font-semibold">
                        {SETTINGS_METADATA.forceAllFeatures.label}
                      </p>
                      <p className="text-xs opacity-80 mt-1">
                        {SETTINGS_METADATA.forceAllFeatures.helpText}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </div>
                <p className="text-xs text-muted-foreground">
                  {SETTINGS_METADATA.forceAllFeatures.description}
                </p>
              </div>
              <Switch
                checked={settings.forceAllFeatures}
                onCheckedChange={(checked) =>
                  updateSetting("forceAllFeatures", checked)
                }
              />
            </div>
          </div>

          {/* Reset Button */}
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={resetToDefaults}
              className="text-muted-foreground hover:text-foreground text-xs"
            >
              Reset to defaults
            </Button>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
