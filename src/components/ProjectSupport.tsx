import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

const sentenceClass = 'cursor-text text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[3px]';

export function ProjectSupport() {
  const { t } = useTranslation();
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [paymentVisible, setPaymentVisible] = useState(false);

  return (
    <section className="space-y-3 border-t border-border pt-6" aria-labelledby="project-support-title">
      <h2 id="project-support-title" className="text-xl font-semibold tracking-normal">{t('projectSupportTitle')}</h2>
      <div className="space-y-3 text-sm leading-6 text-muted-foreground">
        <p>{t('projectSupportFunding')}</p>
        <p>{t('projectSupportAccess')}</p>
        <p>{t('projectSupportCommunity')}</p>
        <p>
          <button
            className={sentenceClass}
            type="button"
            aria-expanded={detailsVisible}
            aria-controls="project-support-details"
            onClick={() => setDetailsVisible(true)}
          >
            {t('projectSupportShowDetails')}
          </button>
        </p>
        <div id="project-support-details" className="space-y-3" hidden={!detailsVisible}>
          {detailsVisible && (
            <>
              <p>{t('projectSupportVoluntary')}</p>
              <p>
                <button
                  className={sentenceClass}
                  type="button"
                  aria-expanded={paymentVisible}
                  aria-controls="project-support-payment"
                  onClick={() => setPaymentVisible(true)}
                >
                  {t('projectSupportShowPayment')}
                </button>
              </p>
              <div id="project-support-payment" className="space-y-3" hidden={!paymentVisible}>
                {paymentVisible && (
                  <>
                    <Button asChild variant="outline">
                      <a
                        href="https://www.paypal.com/paypalme/devidian"
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                      >
                        {t('projectSupportPayPal')}
                      </a>
                    </Button>
                    <p>{t('projectSupportRedirect')}</p>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
