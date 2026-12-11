# Runtime stability

Install `luxureat-runtime-stability.php` as the separate WordPress plugin `luxureat-runtime-stability/luxureat-runtime-stability.php`. Keep it active outside the theme so replacing theme files cannot remove the request guard. It contains no business content, frontend output, mail calls or form submissions.

The December 11 PHP log recorded a missing `routes.php` during Deployer for Git's live-directory deletion. For that plugin's existing `theme` / `install` operation targeting `luxureat-wordpress-theme`, this adapter changes only the destination to a unique staging directory. WordPress still downloads, validates and installs the package. A failed or incomplete install leaves the live directory intact.

All WordPress PHP requests take a shared file lock before loading the theme. After staging succeeds, deployment waits up to ten seconds for existing requests, takes the exclusive lock, renames the old directory aside, switches in the complete staged theme and restores the old directory if the switch fails. The shutdown handler also attempts restoration after an interrupted switch. New PHP requests wait until the switch finishes. Old code backups and failed staging directories are cleaned up; uploads, database content and other packages are untouched. This requires the direct WordPress filesystem and a writable lock file on the same local filesystem. Unsupported environments fail the deployment before touching the live directory.

The MariaDB 5.5.68 server rejects the visitor-statistics task's `ALGORITHM=INPLACE, LOCK=NONE` clause. On servers older than MySQL 5.6.6, the adapter strips that exact trailing clause only from `ALTER TABLE` statements for this WordPress installation's `baiduseo_liuliang` table. The intended indexes and the plugin's bounded metadata-lock wait remain. Modern-server queries, other tables, stored statistics, collection settings and search-submission jobs are untouched.

Verify Tools → Site Health → Info → LuxurEat Runtime Stability: the lock should read `Ready`, and a successful deployment updates `Last staged theme switch (UTC)`. Enable Deployer for Git's cache flush setting so successful deployments clear WP Super Cache. Existing theme cache invalidation remains in place.

Run `php qa/verify_runtime_stability.php` or `npm run check`. The isolated check uses two PHP processes to verify existing and newly arriving readers, failure isolation and package boundaries. It never contacts WordPress or a mail transport.

Integration hooks: [package options](https://developer.wordpress.org/reference/hooks/upgrader_package_options/), [installation result](https://developer.wordpress.org/reference/hooks/upgrader_install_package_result/).

Limits: cached HTML and static assets are served directly by the web server and do not take the PHP lock. The two local directory renames minimize the static-file switch window, but this is not a host-level atomic symlink release. Host termination between renames that bypasses PHP shutdown recovery still requires restoring the retained previous directory. Database version and OPcache configuration remain host settings; neither was changed.
