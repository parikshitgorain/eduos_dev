import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { Modal } from './Modal';

expect.extend(toHaveNoViolations);

describe('Modal - Accessibility Tests', () => {
  let onCloseMock: () => void;

  beforeEach(() => {
    onCloseMock = vi.fn();
  });

  afterEach(() => {
    // Clean up body overflow style
    document.body.style.overflow = '';
  });

  describe('Focus trap', () => {
    it('should focus first focusable element when modal opens', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <button>First Button</button>
          <button>Second Button</button>
        </Modal>
      );

      // Close button is first in DOM order (in header)
      const closeButton = screen.getByRole('button', { name: /close modal/i });
      expect(closeButton).toHaveFocus();
    });

    it('should trap focus within modal', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <button>First Button</button>
          <button>Second Button</button>
        </Modal>
      );

      const firstButton = screen.getByRole('button', { name: /first button/i });
      const secondButton = screen.getByRole('button', { name: /second button/i });
      const closeButton = screen.getByRole('button', { name: /close modal/i });

      // Close button should be focused initially (first in DOM)
      expect(closeButton).toHaveFocus();

      // Tab to first content button
      await user.tab();
      expect(firstButton).toHaveFocus();

      // Tab to second button
      await user.tab();
      expect(secondButton).toHaveFocus();

      // Tab should wrap back to close button
      await user.tab();
      expect(closeButton).toHaveFocus();
    });

    it('should trap focus in reverse with Shift+Tab', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <button>First Button</button>
          <button>Second Button</button>
        </Modal>
      );

      const secondButton = screen.getByRole('button', { name: /second button/i });
      const closeButton = screen.getByRole('button', { name: /close modal/i });

      // Close button should be focused initially
      expect(closeButton).toHaveFocus();

      // Shift+Tab should wrap to last focusable element (second button)
      await user.tab({ shift: true });
      expect(secondButton).toHaveFocus();
    });

    it('should restore focus to previous element when modal closes', () => {
      const triggerButton = document.createElement('button');
      triggerButton.textContent = 'Open Modal';
      document.body.appendChild(triggerButton);
      triggerButton.focus();

      const { rerender } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <button>Modal Button</button>
        </Modal>
      );

      // Close button should be focused (first focusable element)
      const closeButton = screen.getByRole('button', { name: /close modal/i });
      expect(closeButton).toHaveFocus();

      // Close modal
      rerender(
        <Modal isOpen={false} onClose={onCloseMock} title="Test Modal">
          <button>Modal Button</button>
        </Modal>
      );

      // Focus should be restored to trigger button
      expect(triggerButton).toHaveFocus();

      // Cleanup
      document.body.removeChild(triggerButton);
    });

    it('should prevent body scroll when modal is open', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      expect(document.body.style.overflow).toBe('hidden');
    });

    it('should restore body scroll when modal closes', () => {
      const { rerender } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      expect(document.body.style.overflow).toBe('hidden');

      rerender(
        <Modal isOpen={false} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      expect(document.body.style.overflow).toBe('');
    });
  });

  describe('Keyboard navigation', () => {
    it('should close modal on Escape key', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      await user.keyboard('{Escape}');
      expect(onCloseMock).toHaveBeenCalledTimes(1);
    });

    it('should close modal when close button is clicked', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const closeButton = screen.getByRole('button', { name: /close modal/i });
      await user.click(closeButton);
      expect(onCloseMock).toHaveBeenCalledTimes(1);
    });

    it('should close modal when close button is activated with Enter', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const closeButton = screen.getByRole('button', { name: /close modal/i });
      closeButton.focus();
      await user.keyboard('{Enter}');
      expect(onCloseMock).toHaveBeenCalledTimes(1);
    });

    it('should close modal when close button is activated with Space', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const closeButton = screen.getByRole('button', { name: /close modal/i });
      closeButton.focus();
      await user.keyboard(' ');
      expect(onCloseMock).toHaveBeenCalledTimes(1);
    });

    it('should close modal when clicking outside if closeOnClickOutside is true', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal" closeOnClickOutside={true}>
          <p>Content</p>
        </Modal>
      );

      // Click on the backdrop (the outer div with bg-gray-500)
      const backdrop = document.querySelector('.bg-gray-500');
      if (backdrop) {
        await user.click(backdrop as HTMLElement);
        expect(onCloseMock).toHaveBeenCalledTimes(1);
      }
    });

    it('should not close modal when clicking outside if closeOnClickOutside is false', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal" closeOnClickOutside={false}>
          <p>Content</p>
        </Modal>
      );

      const backdrop = screen.getByRole('dialog').parentElement;
      if (backdrop) {
        await user.click(backdrop);
        expect(onCloseMock).not.toHaveBeenCalled();
      }
    });

    it('should not close modal when clicking inside modal content', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal" closeOnClickOutside={true}>
          <p>Content</p>
        </Modal>
      );

      const content = screen.getByText('Content');
      await user.click(content);
      expect(onCloseMock).not.toHaveBeenCalled();
    });
  });

  describe('ARIA dialog pattern', () => {
    it('should have role="dialog"', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
    });

    it('should have aria-modal="true"', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveAttribute('aria-modal', 'true');
    });

    it('should have aria-labelledby pointing to title', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveAttribute('aria-labelledby', 'modal-title');

      const title = screen.getByText('Test Modal');
      expect(title).toHaveAttribute('id', 'modal-title');
    });

    it('should have descriptive title', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Confirm Delete">
          <p>Are you sure?</p>
        </Modal>
      );

      expect(screen.getByText('Confirm Delete')).toBeInTheDocument();
    });

    it('should have accessible close button with aria-label', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const closeButton = screen.getByRole('button', { name: /close modal/i });
      expect(closeButton).toHaveAttribute('aria-label', 'Close modal');
    });
  });

  describe('Screen reader support', () => {
    it('should announce modal title to screen readers', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Important Notice">
          <p>Please read this carefully</p>
        </Modal>
      );

      const dialog = screen.getByRole('dialog', { name: /important notice/i });
      expect(dialog).toBeInTheDocument();
    });

    it('should render modal content accessibly', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>This is the modal content</p>
          <button>Action Button</button>
        </Modal>
      );

      expect(screen.getByText('This is the modal content')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /action button/i })).toBeInTheDocument();
    });

    it('should render footer content accessibly', () => {
      render(
        <Modal
          isOpen={true}
          onClose={onCloseMock}
          title="Test Modal"
          footer={
            <>
              <button>Cancel</button>
              <button>Confirm</button>
            </>
          }
        >
          <p>Content</p>
        </Modal>
      );

      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /confirm/i })).toBeInTheDocument();
    });

    it('should not render when isOpen is false', () => {
      render(
        <Modal isOpen={false} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('Modal sizes', () => {
    it('should apply small size class', () => {
      const { container } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal" size="sm">
          <p>Content</p>
        </Modal>
      );

      const modalContent = container.querySelector('.max-w-md');
      expect(modalContent).toBeInTheDocument();
    });

    it('should apply medium size class (default)', () => {
      const { container } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Content</p>
        </Modal>
      );

      const modalContent = container.querySelector('.max-w-lg');
      expect(modalContent).toBeInTheDocument();
    });

    it('should apply large size class', () => {
      const { container } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal" size="lg">
          <p>Content</p>
        </Modal>
      );

      const modalContent = container.querySelector('.max-w-2xl');
      expect(modalContent).toBeInTheDocument();
    });

    it('should apply extra large size class', () => {
      const { container } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal" size="xl">
          <p>Content</p>
        </Modal>
      );

      const modalContent = container.querySelector('.max-w-4xl');
      expect(modalContent).toBeInTheDocument();
    });
  });

  describe('WCAG 2.1 Level AA compliance', () => {
    it('should have no accessibility violations', async () => {
      const { container } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Modal content</p>
        </Modal>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no accessibility violations with footer', async () => {
      const { container } = render(
        <Modal
          isOpen={true}
          onClose={onCloseMock}
          title="Test Modal"
          footer={
            <>
              <button>Cancel</button>
              <button>Confirm</button>
            </>
          }
        >
          <p>Modal content</p>
        </Modal>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have no accessibility violations with form inputs', async () => {
      const { container } = render(
        <Modal isOpen={true} onClose={onCloseMock} title="Edit Profile">
          <form>
            <label htmlFor="name">Name</label>
            <input id="name" type="text" />
            <label htmlFor="email">Email</label>
            <input id="email" type="email" />
          </form>
        </Modal>
      );

      const results = await axe(container);
      expect(results).toHaveNoViolations();
    });

    it('should have visible focus indicators', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <button>Button 1</button>
          <button>Button 2</button>
        </Modal>
      );

      const closeButton = screen.getByRole('button', { name: /close modal/i });

      // Close button should be focused initially
      expect(closeButton).toHaveFocus();
      expect(closeButton).toHaveClass('focus:outline-none', 'focus:ring-2', 'focus:ring-primary-500');
      
      // Tab to first content button
      const button1 = screen.getByRole('button', { name: /button 1/i });
      await user.tab();
      expect(button1).toHaveFocus();
    });
  });

  describe('Complex focus scenarios', () => {
    it('should handle modal with no focusable elements', () => {
      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <p>Just text content, no buttons</p>
        </Modal>
      );

      // Close button should still be focusable
      const closeButton = screen.getByRole('button', { name: /close modal/i });
      expect(closeButton).toBeInTheDocument();
    });

    it('should handle modal with disabled elements', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <button disabled>Disabled Button</button>
          <button>Enabled Button</button>
        </Modal>
      );

      const closeButton = screen.getByRole('button', { name: /close modal/i });
      const enabledButton = screen.getByRole('button', { name: /enabled button/i });

      // Close button should be focused first
      expect(closeButton).toHaveFocus();

      // Tab should skip disabled button and go to enabled button
      await user.tab();
      expect(enabledButton).toHaveFocus();
    });

    it('should handle modal with links', async () => {
      const user = userEvent.setup();

      render(
        <Modal isOpen={true} onClose={onCloseMock} title="Test Modal">
          <a href="#link1">Link 1</a>
          <a href="#link2">Link 2</a>
        </Modal>
      );

      const closeButton = screen.getByRole('button', { name: /close modal/i });
      const link1 = screen.getByRole('link', { name: /link 1/i });
      const link2 = screen.getByRole('link', { name: /link 2/i });

      // Close button should be focused first
      expect(closeButton).toHaveFocus();

      // Tab to first link
      await user.tab();
      expect(link1).toHaveFocus();

      // Tab to second link
      await user.tab();
      expect(link2).toHaveFocus();

      // Wrap back to close button
      await user.tab();
      expect(closeButton).toHaveFocus();
    });
  });
});
