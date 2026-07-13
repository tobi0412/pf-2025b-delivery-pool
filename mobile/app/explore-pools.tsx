import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ExplorePoolsScreen from '../src/screens/ExplorePoolsScreen';

export default function ExplorePoolsRoute() {
  const router = useRouter();
  return <ExplorePoolsScreen onBack={() => router.back()} />;
}
