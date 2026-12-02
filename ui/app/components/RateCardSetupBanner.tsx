import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { rateCardSettingsUrl } from "../utils/settingsLink";

const ACCOUNT_MGMT_URL = "https://myaccount.dynatrace.com";

const Step: React.FC<{ n: number; children: React.ReactNode }> = ({ n, children }) => (
  <Flex gap={12} alignItems="flex-start">
    <span
      style={{
        flexShrink: 0,
        width: 24,
        height: 24,
        borderRadius: 999,
        display: "grid",
        placeItems: "center",
        fontSize: 12,
        fontWeight: 700,
        color: Colors.Text.Primary.Default,
        background: Colors.Background.Container.Primary.Default,
      }}
    >
      {n}
    </span>
    <Text textStyle="small" style={{ lineHeight: 1.6 }}>{children}</Text>
  </Flex>
);

const Code: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <code style={{ padding: "1px 6px", borderRadius: 6, background: Colors.Background.Container.Neutral.Default, fontSize: 12 }}>{children}</code>
);

/**
 * Account rate card setup — only what is required, nothing else:
 * one OAuth client with ONE permission, three values pasted in settings.
 */
export const RateCardSetupBanner: React.FC = () => (
  <Flex flexDirection="column" gap={16}>
    <div
      style={{
        borderRadius: 12,
        padding: "10px 14px",
        background: Colors.Background.Container.Primary.Default,
        border: `1px solid ${Colors.Border.Primary.Default}`,
      }}
    >
      <Text textStyle="small">
        Required permission (only this one): <strong>Account UAC read</strong> — <Code>account-uac-read</Code>
      </Text>
    </div>

    <Step n={1}>
      In <a href={ACCOUNT_MGMT_URL} target="_blank" rel="noreferrer" style={{ color: Colors.Text.Primary.Default }}>myaccount.dynatrace.com</a> go to{" "}
      <strong>Identity &amp; access management → OAuth clients → Create client</strong> and select only <Code>account-uac-read</Code>.
    </Step>
    <Step n={2}>
      Copy three values: <strong>Client ID</strong> (starts with <Code>dt0s02.</Code>), <strong>Client secret</strong> (shown only once) and the{" "}
      <strong>Account ID</strong> (the UUID in the myaccount URL: <Code>account/&lt;UUID&gt;</Code>).
    </Step>
    <Step n={3}>
      Open{" "}
      <a href={rateCardSettingsUrl()} target="_blank" rel="noreferrer" style={{ color: Colors.Text.Primary.Default, fontWeight: 600 }}>
        Configure rate card
      </a>
      , choose <strong>Account Rate Card</strong> and paste the three values. Leave every other field as it is.
    </Step>
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      Account with several tenants? Add <Code>account-env-read</Code> to the same client (optional) to see tenant names in the scope selector; without it the tenant ID is shown.
    </Text>
    <Text textStyle="small" style={{ color: Colors.Text.Neutral.Subdued }}>
      If prices do not change after saving, allow outbound calls to <Code>sso.dynatrace.com</Code> and <Code>api.dynatrace.com</Code> in{" "}
      <strong>Settings → General → External requests</strong>.
    </Text>
  </Flex>
);
