// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Alert, Button } from '@mui/joy';

type SaveButtonProps = {
  /** The name in the form. Without one, nobody could tell the entry apart. */
  name: string;
  /** Saves what is in the form, or throws an error that says why it cannot. */
  onSave: () => Promise<void>;
};

/** The button at the end of a form, and why the form could not be saved. */
export default function SaveButton({
  name,
  onSave,
}: SaveButtonProps): ReactElement {
  const { t } = useTranslation();
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const handleSave = async (): Promise<void> => {
    if (!name.trim()) {
      setProblem('A name is required.');
      return;
    }
    // a second click must not store a second entry
    setIsSaving(true);
    try {
      await onSave();
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {problem && (
        <Alert color="danger" sx={{ mt: 1 }}>
          {t(problem)}
        </Alert>
      )}
      <Button disabled={isSaving} onClick={handleSave}>
        {t('Save')}
      </Button>
    </>
  );
}
