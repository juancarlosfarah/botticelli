// SPDX-FileCopyrightText: 2023 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';

import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import Box from '@mui/joy/Box';
import Breadcrumbs from '@mui/joy/Breadcrumbs';
import Link from '@mui/joy/Link';

const CustomBreadcrumbs = (): ReactElement => {
  const { t } = useTranslation();
  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <Breadcrumbs
          size="sm"
          aria-label={t('breadcrumbs')}
          separator={<ChevronRightRoundedIcon />}
          sx={{ pl: 0 }}
        >
          <Link
            underline="none"
            color="neutral"
            aria-label={t('Home')}
            component={RouterLink}
            to="/"
          >
            <HomeRoundedIcon />
          </Link>
          {/*<Link*/}
          {/*  underline="hover"*/}
          {/*  color="neutral"*/}
          {/*  component={RouterLink}*/}
          {/*  fontSize={12}*/}
          {/*  fontWeight={500}*/}
          {/*  to="/"*/}
          {/*>*/}
          {/*  Dashboard*/}
          {/*</Link>*/}
        </Breadcrumbs>
      </Box>
    </>
  );
};

export default CustomBreadcrumbs;
