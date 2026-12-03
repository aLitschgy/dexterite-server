// SPDX-License-Identifier: AGPL-3.0-only
// Confirms a manual observation: date, optional location and notes.
import {
  LOCATION_PRECISION_MAX,
  type Location,
  NOTES_MAX_LENGTH,
  type TaxonSummary,
} from '@dexterite/domain';
import { LocateFixed, MapPin, X } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Form } from 'react-aria-components';
import { useCreateObservation } from '../../api/hooks.ts';
import { errorMessage, fieldErrors } from '../../lib/errors.ts';
import { fromLocalInput, toLocalInput } from '../../lib/format.ts';
import { Button, IconButton } from '../../ui/Button.tsx';
import { TextField } from '../../ui/Field.tsx';
import { GroupTile } from '../../ui/GroupIcon.tsx';
import { Sheet } from '../../ui/Sheet.tsx';
import { TaxonName, taxonTitle } from '../../ui/TaxonName.tsx';
import { useToast } from '../../ui/Toast.tsx';

interface Position {
  location: Location;
  precision: number;
}

type Locating = 'idle' | 'pending' | 'denied';

function CheckOffForm({ taxon, close }: { taxon: TaxonSummary; close: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const create = useCreateObservation();
  const [observedAt, setObservedAt] = useState(() => toLocalInput(new Date()));
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState<Locating>('idle');
  const [notes, setNotes] = useState('');

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setLocating('denied');
      return;
    }
    setLocating('pending');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition({
          location: { latitude: coords.latitude, longitude: coords.longitude },
          precision: Math.min(LOCATION_PRECISION_MAX, Math.max(1, Math.round(coords.accuracy))),
        });
        setLocating('idle');
      },
      () => {
        setLocating('denied');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    const at = fromLocalInput(observedAt);
    if (at === null) return;
    create.mutate(
      {
        taxonId: taxon.id,
        observedAt: at,
        ...(position ? { location: position.location, locationPrecision: position.precision } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      {
        onSuccess: () => {
          toast(t('checkOff.done', { name: taxonTitle(taxon) }));
          close();
        },
      },
    );
  };

  const dateErrors = fieldErrors(t, create.error, '/observedAt', 'checkOff.errors');
  const taxonErrors = fieldErrors(t, create.error, '/taxonId', 'checkOff.errors');
  const formError =
    create.error && dateErrors.length === 0
      ? (taxonErrors[0] ?? errorMessage(t, create.error, 'checkOff.errors'))
      : null;

  return (
    <Form className="form" onSubmit={onSubmit}>
      <div className="checkoff__taxon">
        <GroupTile group={taxon.displayGroup} size={48} />
        <TaxonName taxon={taxon} />
      </div>
      {formError !== null && (
        <p className="form-error" role="alert">
          {formError}
        </p>
      )}
      <TextField
        label={t('checkOff.observedAt')}
        type="datetime-local"
        isRequired
        value={observedAt}
        onChange={setObservedAt}
        errors={dateErrors}
      />
      <div className="field">
        <span className="field__label">{t('checkOff.location')}</span>
        {position ? (
          <div className="location-value">
            <MapPin aria-hidden size={18} />
            <span>
              {t('checkOff.locationValue', {
                lat: position.location.latitude.toFixed(5),
                lon: position.location.longitude.toFixed(5),
                precision: position.precision,
              })}
            </span>
            <IconButton
              icon={X}
              label={t('checkOff.clearLocation')}
              onPress={() => {
                setPosition(null);
              }}
            />
          </div>
        ) : (
          <div className="location-value">
            <Button
              variant="secondary"
              size="sm"
              icon={LocateFixed}
              onPress={locate}
              isPending={locating === 'pending'}
            >
              {locating === 'pending' ? t('checkOff.locating') : t('checkOff.useMyLocation')}
            </Button>
            {locating === 'denied' && <span className="faint">{t('checkOff.locationDenied')}</span>}
          </div>
        )}
      </div>
      <TextField
        label={`${t('checkOff.notes')} (${t('common.optional')})`}
        multiline
        value={notes}
        onChange={setNotes}
        maxLength={NOTES_MAX_LENGTH}
      />
      <div className="form-actions">
        <Button variant="ghost" onPress={close}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" isPending={create.isPending}>
          {t('checkOff.submit')}
        </Button>
      </div>
    </Form>
  );
}

export function CheckOffSheet({
  taxon,
  onClose,
}: {
  taxon: TaxonSummary | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet
      isOpen={taxon !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={taxon ? t('checkOff.title', { name: taxonTitle(taxon) }) : ''}
    >
      {(close) => (taxon ? <CheckOffForm taxon={taxon} close={close} /> : null)}
    </Sheet>
  );
}
