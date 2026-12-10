DELETE verification FROM `EmailVerification` AS verification
LEFT JOIN `User` AS account ON account.`email` = verification.`email`
WHERE account.`id` IS NULL;

ALTER TABLE `EmailVerification`
  ADD CONSTRAINT `EmailVerification_email_fkey`
  FOREIGN KEY (`email`) REFERENCES `User`(`email`)
  ON DELETE CASCADE ON UPDATE CASCADE;
