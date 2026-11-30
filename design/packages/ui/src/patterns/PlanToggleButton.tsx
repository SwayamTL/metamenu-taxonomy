import { ClipboardCheck } from 'lucide-react';
import { Button, type ButtonProps } from '../primitives/Button';

export interface PlanToggleButtonProps
  extends Omit<ButtonProps, 'pressed' | 'onClick' | 'onToggle' | 'children' | 'asChild'> {
  added: boolean;
  onToggle: (added: boolean) => void;
  addLabel?: string;
  addedLabel?: string;
  /** Name of the item, for an unambiguous accessible label in tables. */
  itemName?: string;
  /** Show the clipboard icon (header button). */
  withIcon?: boolean;
}

/** "Add to plan" ⇄ "In plan" toggle. Green when added. */
export function PlanToggleButton({
  added,
  onToggle,
  addLabel = 'Add to plan',
  addedLabel = 'In plan',
  itemName,
  withIcon,
  size = 'sm',
  ...props
}: PlanToggleButtonProps) {
  const label = added ? addedLabel : addLabel;
  return (
    <Button
      size={size}
      pressed={added}
      onClick={() => onToggle(!added)}
      aria-label={itemName ? `${itemName}: ${added ? 'in the action plan' : 'add to the action plan'}` : undefined}
      {...props}
    >
      {withIcon && <ClipboardCheck size={16} aria-hidden />}
      {label}
    </Button>
  );
}
